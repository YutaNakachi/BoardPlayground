import { joinAttemptKey, pendingJoinHeaders, postSeat } from "./room-attempt";
import { inviteEvent } from "../ga4";
import type { JoinPreview } from "./join-availability";
import type { ForfeitKind } from "./forfeit";
import type { MovePayload } from "./moves";
import { MOVE_CONFLICT_NOTICE } from "./move-sync";
import { getOrCreatePlayerId } from "./player-id";
import { PLAYER_TOKEN_HEADER } from "./player-token-header";
import { readRoomTokenByCode, removeRoomToken, saveRoomToken } from "./room-token-store";
import type { RoomGameState, RoomInfo, RoomPlayer } from "./types";

const noStore: RequestInit = { cache: "no-store" };

function jsonHeaders(playerToken?: string | null): HeadersInit {
  return playerToken
    ? { "Content-Type": "application/json", [PLAYER_TOKEN_HEADER]: playerToken }
    : { "Content-Type": "application/json" };
}

export class RoomMoveError extends Error {
  readonly status: number;
  readonly serverVersion: number | null;
  readonly gameState: RoomGameState | null;

  constructor(
    message: string,
    status: number,
    serverVersion: number | null,
    gameState: RoomGameState | null
  ) {
    super(message);
    this.name = "RoomMoveError";
    this.status = status;
    this.serverVersion = serverVersion;
    this.gameState = gameState;
  }
}

function conflictGameState(body: unknown): {
  serverVersion: number | null;
  gameState: RoomGameState | null;
} {
  if (!body || typeof body !== "object") {
    return { serverVersion: null, gameState: null };
  }
  const record = body as {
    version?: unknown;
    gameState?: unknown;
  };
  const topVersion =
    typeof record.version === "number" ? record.version : null;
  const raw = record.gameState;
  if (!raw || typeof raw !== "object") {
    return { serverVersion: topVersion, gameState: null };
  }
  const gameState = raw as RoomGameState;
  const version =
    typeof gameState.version === "number" ? gameState.version : topVersion;
  if (version == null || gameState.state == null) {
    return { serverVersion: topVersion, gameState: null };
  }
  return {
    serverVersion: version,
    gameState: { ...gameState, version },
  };
}

export type CreateRoomResponse = {
  roomId: string;
  code: string;
  playerId: string;
  /** この席の操作用トークン（本人にだけ返る） */
  playerToken: string;
  seatIndex: number;
};

export type JoinRoomResponse = {
  resumed: boolean;
  roomId: string;
  code: string;
  playerId: string;
  playerToken: string;
  seatIndex: number;
  status: string;
  gameSlug: string;
  players: RoomPlayer[];
  hostSeat: number | null;
  gameOptions?: Record<string, unknown>;
};

export async function createRoom(
  gameSlug: string,
  displayName: string,
  gameOptions?: Record<string, unknown>
): Promise<CreateRoomResponse> {
  const playerId = getOrCreatePlayerId();
  return postSeat<CreateRoomResponse>("bp_create_attempt_" + gameSlug, "/api/rooms/create", {
    ...noStore,
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ gameSlug, displayName, playerId, gameOptions }),
  }, saveSeat, async res => {
    const err = await res.json().catch(() => ({}));
    return new Error(err.error ?? "部屋の作成に失敗しました");
  });
}

function saveSeat(data: CreateRoomResponse) {
  saveRoomToken({ roomId: data.roomId, code: data.code, token: data.playerToken });
}

export async function previewJoin(code: string, signal: AbortSignal): Promise<JoinPreview | "missing" | "expired"> {
  const res = await fetch("/api/rooms/join", {
    ...noStore,
    method: "POST",
    signal,
    headers: { ...jsonHeaders(readRoomTokenByCode(code)), ...pendingJoinHeaders(code) },
    body: JSON.stringify({ code, playerId: getOrCreatePlayerId(), preview: true }),
  });
  if (res.status === 404) return "missing";
  if (res.status === 410) return "expired";
  if (!res.ok) throw new Error("Room preview unavailable");
  return res.json();
}

export async function joinRoom(
  code: string,
  displayName: string,
  resumeOnly = false
): Promise<JoinRoomResponse> {
  const playerId = getOrCreatePlayerId();
  // 同じブラウザで参加済みなら、保存済みトークンで同じ席へ戻る
  const savedToken = readRoomTokenByCode(code);
  return postSeat<JoinRoomResponse>(joinAttemptKey(code), "/api/rooms/join", {
    ...noStore,
    method: "POST",
    headers: jsonHeaders(savedToken),
    body: JSON.stringify({ code, displayName: resumeOnly ? undefined : displayName, playerId, resumeOnly }),
  }, saveSeat, async res => {
    const err = await res.json().catch(() => ({}));
    if (res.status === 409 && err.gameSlug && err.reason) {
      inviteEvent("room_join_rejected", err.gameSlug, err.reason);
    }
    return new Error(err.error ?? "部屋への参加に失敗しました");
  });
}

export class RoomReadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "RoomReadError";
  }
}

async function readRoomOnce(
  roomId: string,
  playerToken?: string | null
): Promise<{
  room: RoomInfo;
  gameState: RoomGameState | null;
}> {
  const res = await fetch(`/api/rooms/${roomId}`, {
    ...noStore,
    signal: AbortSignal.timeout(12000),
    headers: playerToken ? { [PLAYER_TOKEN_HEADER]: playerToken } : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new RoomReadError(err.error ?? "部屋情報の取得に失敗しました", res.status);
  }
  return res.json();
}

/** 部屋と盤面の読み取りの間に開始・退出が確定した場合、古い局IDと次の盤面を組み合わせない。 */
export async function fetchRoom(roomId: string, playerToken?: string | null) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const data = await readRoomOnce(roomId, playerToken);
    const { room, gameState } = data;
    if (room.status === "waiting" && !gameState) return data;
    if (room.status === "playing" && gameState) return data;
    if (room.status === "finished" && (gameState?.state as { phase?: string } | undefined)?.phase === "game-over") {
      return data;
    }
  }
  throw new RoomReadError("対局状態を同期中です", 503);
}

export async function findRoomToWatch(
  code: string,
  signal: AbortSignal
): Promise<{ roomId: string; gameSlug: string }> {
  const res = await fetch(`/api/rooms/watch?code=${encodeURIComponent(code)}`, {
    ...noStore,
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "観戦する部屋を開けませんでした");
  }
  return res.json();
}

export type StartRoomParams = {
  firstPlayer?: number;
  gameOptions?: Record<string, unknown>;
  roundId?: string;
};

export async function startRoomGame(
  roomId: string,
  playerToken: string,
  params?: StartRoomParams
): Promise<void> {
  const res = await fetch(`/api/rooms/${roomId}/start`, {
    ...noStore,
    method: "POST",
    headers: jsonHeaders(playerToken),
    body: JSON.stringify({
      firstPlayer: params?.firstPlayer,
      gameOptions: params?.gameOptions,
      roundId: params?.roundId,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "ゲームの開始に失敗しました");
  }
}

export async function setRoomRematchReady(
  roomId: string,
  playerToken: string,
  roundId: string,
  ready: boolean
): Promise<void> {
  const res = await fetch(`/api/rooms/${roomId}/ready`, {
    ...noStore,
    method: "PUT",
    headers: jsonHeaders(playerToken),
    body: JSON.stringify({ roundId, ready }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "準備状態を保存できませんでした");
  }
}

/**
 * いまの対局の識別子。画面の更新（refreshRoom）は、後から始まった取得に追い越されると
 * 結果を捨てるので、送る直前の確認には使わずここで直接読む。読めなければ手元の値を返す。
 */
async function latestRoundId(roomId: string, playerToken: string, known: string): Promise<string> {
  try {
    return (await fetchRoom(roomId, playerToken)).room.roundId ?? known;
  } catch {
    return known;
  }
}

export async function leaveRoom(roomId: string, playerToken: string, knownRoundId: string): Promise<void> {
  const send = async () =>
    fetch(`/api/rooms/${roomId}/leave`, {
      ...noStore,
      method: "POST",
      headers: jsonHeaders(playerToken),
      body: JSON.stringify({ roundId: await latestRoundId(roomId, playerToken, knownRoundId) }),
    });
  let res = await send();
  // 読んでから送るまでの間に相手が退出すると識別子が変わる。もう一度だけやり直す
  if (res.status === 409) res = await send();
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "退出できませんでした");
  }
  removeRoomToken(roomId, playerToken);
}

export async function forfeitRoomMatch(
  roomId: string,
  playerToken: string,
  roundId: string,
  kind: ForfeitKind
): Promise<void> {
  // 投了・途中終了は本人が見ていた局だけを対象にする。次局のIDに差し替えない。
  const res = await fetch(`/api/rooms/${roomId}/forfeit`, {
    ...noStore,
    method: "POST",
    headers: jsonHeaders(playerToken),
    body: JSON.stringify({ roundId, kind }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? "対局を終えられませんでした");
  }
}

export async function updateRoomGameOptions(
  roomId: string,
  playerToken: string,
  gameOptions: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/rooms/${roomId}/options`, {
    ...noStore,
    method: "PATCH",
    headers: jsonHeaders(playerToken),
    body: JSON.stringify({ gameOptions }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    gameOptions?: Record<string, unknown>;
  };
  if (!res.ok) {
    throw new Error(body.error ?? "設定の保存に失敗しました");
  }
  return (body.gameOptions as Record<string, unknown> | undefined) ?? gameOptions;
}

const MOVE_TIMEOUT_MS = 15_000;

export async function sendRoomMove(
  roomId: string,
  playerToken: string,
  move: MovePayload,
  expectedVersion: number,
  roundId?: string
): Promise<RoomGameState> {
  let res: Response;
  try {
    res = await fetch(`/api/rooms/${roomId}/move`, {
      ...noStore,
      method: "POST",
      headers: jsonHeaders(playerToken),
      body: JSON.stringify({ move, expectedVersion, roundId }),
      // 応答が返らないと「送信中」のまま次の手を打てなくなるため、上限を設ける。
      // サーバーで保存済みだった場合は、呼び出し側の取り直しで新しい版として反映される。
      signal: AbortSignal.timeout(MOVE_TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    throw new RoomMoveError(
      timedOut ? "通信がタイムアウトしました。最新の盤面を読み込みます。" : "通信に失敗しました。最新の盤面を読み込みます。",
      0,
      null,
      null
    );
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const conflict = conflictGameState(err);
    const message =
      err.error === "State conflict"
        ? MOVE_CONFLICT_NOTICE
        : (err.error ?? "手の送信に失敗しました");
    throw new RoomMoveError(
      message,
      res.status,
      conflict.serverVersion,
      conflict.gameState
    );
  }
  const data = await res.json();
  return data.gameState;
}
