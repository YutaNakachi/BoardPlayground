import { createHash, randomBytes, timingSafeEqual } from "crypto";

/**
 * 部屋ごとのプレイヤートークン（サーバー専用）。
 * 作成・参加時に発行し、平文は本人のブラウザにだけ返す。DB には SHA-256 だけを保存する。
 * move / start / options などの操作はこのトークンで席を特定する（playerId は認証に使わない）。
 */

import { PLAYER_TOKEN_HEADER } from "./player-token-header";

export { PLAYER_TOKEN_HEADER };

const TOKEN_BYTES = 32;
/** 32 バイトの base64url（パディングなし）は 43 文字 */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function generatePlayerToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function isWellFormedPlayerToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_RE.test(value);
}

export function hashPlayerToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 保存済みハッシュとトークンを定数時間で照合する */
export function playerTokenMatches(
  token: string | null | undefined,
  storedHash: string | null | undefined
): boolean {
  if (!isWellFormedPlayerToken(token) || !storedHash) return false;
  const actual = Buffer.from(hashPlayerToken(token), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (actual.length !== expected.length || expected.length === 0) return false;
  return timingSafeEqual(actual, expected);
}

export function readPlayerTokenHeader(request: Request): string | null {
  const raw = request.headers.get(PLAYER_TOKEN_HEADER)?.trim();
  return isWellFormedPlayerToken(raw) ? raw : null;
}

/** 作成・参加の応答が失われても、同じ秘密を持つ端末にだけ同じ席の証明を返す。 */
export function attemptPlayerToken(request: Request, scope: string): string | null {
  const secret = request.headers.get("x-room-attempt");
  if (!isWellFormedPlayerToken(secret)) return null;
  return createHash("sha256").update(scope + ":" + secret).digest("base64url");
}
