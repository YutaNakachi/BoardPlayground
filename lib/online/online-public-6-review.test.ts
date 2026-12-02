/**
 * #250 レビュー指摘向けの横断テスト:
 * - 不正入力の拒否（from 欠け・型違い・盤外）
 * - 6本の終局後の手の拒否
 * - モリス・タフル・砲塔戦棋の決着
 * - シェア四目 2×2 勝ち
 * - 五路の札交換・先手席抽選
 */
import { fromGivenFourCore } from "./move-adapters/given-four";
import { applyMove, createInitialState } from "./moves";
import type {
  BrandubhOnlineState,
  FiveFormsOnlineState,
  GivenFourOnlineState,
  HasamiShogiOnlineState,
  NineMensMorrisOnlineState,
  SenkaiSenkiOnlineState,
} from "./move-types";
import { initialGivenFour } from "@/lib/play/given-four";
import { fiveFormsMoves, initialFiveForms, SIZE as FF_SIZE } from "@/lib/play/five-forms";
import { ssIndex } from "@/lib/play/senkai-senki";
import { seatForFiveFormsRole } from "./move-adapters/five-forms";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

// --- 不正入力（型・範囲・必須） ---
{
  const opening = createInitialState("brandubh") as BrandubhOnlineState;
  const missingFrom = applyMove("brandubh", opening, 0, {
    type: "brandubh",
    from: undefined as unknown as number,
    to: 2,
  });
  assert("error" in missingFrom, "brandubh: from 欠けを拒否");

  const oob = applyMove("brandubh", opening, 0, {
    type: "brandubh",
    from: 0,
    to: 99,
  });
  assert("error" in oob, "brandubh: 盤外 to を拒否");

  const wrongType = applyMove("brandubh", opening, 0, {
    type: "place",
    index: 0,
  });
  assert("error" in wrongType, "brandubh: 型違いを拒否");

  const floatIdx = applyMove("brandubh", opening, 0, {
    type: "brandubh",
    from: 1.5 as unknown as number,
    to: 2,
  });
  assert("error" in floatIdx, "brandubh: 非整数 from を拒否");
}

{
  const opening = createInitialState("hasami-shogi") as HasamiShogiOnlineState;
  const missingFrom = applyMove("hasami-shogi", opening, 0, {
    type: "hasami-shogi",
    from: undefined as unknown as number,
    to: 63,
  });
  assert("error" in missingFrom, "hasami: from 欠けを拒否");

  const oob = applyMove("hasami-shogi", opening, 0, {
    type: "hasami-shogi",
    from: 72,
    to: 999,
  });
  assert("error" in oob, "hasami: 盤外を拒否");
}

{
  const opening = createInitialState("senkai-senki") as SenkaiSenkiOnlineState;
  const badRotate = applyMove("senkai-senki", opening, 0, {
    type: "senkai-senki",
    pieceId: 0,
    action: { kind: "rotate" } as { kind: "rotate"; facing: 0 },
  });
  assert("error" in badRotate, "senkai: facing 欠けを拒否");

  const badMove = applyMove("senkai-senki", opening, 0, {
    type: "senkai-senki",
    pieceId: 0,
    action: { kind: "move", to: 999 },
  });
  assert("error" in badMove, "senkai: 盤外 move を拒否");

  const badPiece = applyMove("senkai-senki", opening, 0, {
    type: "senkai-senki",
    pieceId: Number.NaN,
    action: { kind: "shoot" },
  });
  assert("error" in badPiece, "senkai: 非整数 pieceId を拒否");
}

{
  const opening = createInitialState(
    "nine-mens-morris"
  ) as NineMensMorrisOnlineState;
  const oob = applyMove("nine-mens-morris", opening, 0, {
    type: "nine-mens-morris",
    point: 99,
  });
  assert("error" in oob, "morris: 盤外 point を拒否");

  const badType = applyMove("nine-mens-morris", opening, 0, {
    type: "place",
    index: 0,
  });
  assert("error" in badType, "morris: 型違いを拒否");
}

{
  const opening = createInitialState("five-forms") as FiveFormsOnlineState;
  const seat = seatForFiveFormsRole(0, opening.starterSeat);
  const bad = applyMove("five-forms", opening, seat, {
    type: "five-forms",
    move: { type: "play", cardIndex: 0, from: 0, to: 99 },
  });
  assert("error" in bad, "five-forms: 盤外を拒否");

  const missingMove = applyMove("five-forms", opening, seat, {
    type: "five-forms",
    move: undefined as unknown as { type: "pass"; cardIndex: 0 },
  });
  assert("error" in missingMove, "five-forms: move 欠けを拒否");
}

{
  const opening = createInitialState("given-four") as GivenFourOnlineState;
  const oob = applyMove("given-four", opening, 0, {
    type: "place",
    index: 99,
  });
  assert("error" in oob, "given-four: 盤外 place を拒否");

  const badGive = applyMove("given-four", opening, 0, {
    type: "give",
    piece: 1.5 as unknown as number,
  });
  assert("error" in badGive, "given-four: 非整数 piece を拒否");
}

// --- モリス決着（相手駒を3→2にして勝ち） ---
{
  const board: (0 | 1 | null)[] = Array(24).fill(null);
  // P0 3個（ミル外）、P1 3個（ミル外の取り対象）
  board[0] = 0;
  board[2] = 0;
  board[21] = 0;
  board[3] = 1;
  board[5] = 1;
  board[14] = 1;
  const morris: NineMensMorrisOnlineState = {
    board,
    toPlace: [0, 0],
    current: 0,
    selected: null,
    removing: true,
    over: false,
    winners: [],
    notice: "取る",
    step: "remove",
    phase: "playing",
  };
  const won = applyMove("nine-mens-morris", morris, 0, {
    type: "nine-mens-morris",
    point: 3,
  });
  assert(!("error" in won), "morris 取り");
  if ("error" in won) throw new Error("unreachable");
  const after = won.state as NineMensMorrisOnlineState;
  assert(after.phase === "game-over", "morris 決着");
  assert(after.winners[0] === 0, "morris 勝者");
}

// --- タフル決着（キング逃走） ---
{
  const board = Array(49).fill(null) as BrandubhOnlineState["board"];
  board[7] = { player: 1, king: true };
  board[3] = { player: 0 };
  const brandubh: BrandubhOnlineState = {
    board,
    current: 1,
    ply: 10,
    attackSeat: 0,
    phase: "playing",
    winner: null,
    winReason: null,
  };
  // 守り側は席1（attackSeat=0）
  const escaped = applyMove("brandubh", brandubh, 1, {
    type: "brandubh",
    from: 7,
    to: 0,
  });
  assert(!("error" in escaped), "brandubh 逃走手");
  if ("error" in escaped) throw new Error("unreachable");
  const after = escaped.state as BrandubhOnlineState;
  assert(after.phase === "game-over", "brandubh 決着");
  assert(after.winner === 1 && after.winReason === "escape", "逃走勝ち");
}

// --- 砲塔戦棋決着（特攻車が指揮車に体当たり） ---
{
  const cells: (number | null)[] = Array(25).fill(null);
  const pieces: SenkaiSenkiOnlineState["pieces"] = {
    10: {
      id: 10,
      owner: 0,
      type: "scout",
      facing: 0,
      rotateToken: false,
    },
    11: {
      id: 11,
      owner: 1,
      type: "command",
      facing: 0,
      rotateToken: false,
    },
  };
  cells[ssIndex(2, 2)] = 10;
  cells[ssIndex(0, 0)] = 11;
  const senkai: SenkaiSenkiOnlineState = {
    cells,
    pieces,
    current: 0,
    gameOver: false,
    winner: null,
    winReason: null,
    lockedAfterRotate: null,
    skipRotateGrant: false,
    phase: "playing",
  };
  const ram = applyMove("senkai-senki", senkai, 0, {
    type: "senkai-senki",
    pieceId: 10,
    action: { kind: "move", to: ssIndex(0, 0) },
  });
  assert(!("error" in ram), "senkai 体当たり");
  if ("error" in ram) throw new Error("unreachable");
  const after = ram.state as SenkaiSenkiOnlineState;
  assert(after.phase === "game-over", "senkai 決着");
  assert(after.winner === 0, "senkai 勝者");
}

// --- 終局後の拒否（6本・状態を直接終局に） ---
{
  const givenOver = fromGivenFourCore({
    ...initialGivenFour(),
    result: { kind: "draw" },
    ply: 16,
  });
  assert(givenOver.phase === "game-over", "given-four over");
  assert(
    "error" in applyMove("given-four", givenOver, 0, { type: "give", piece: 0 }) &&
      (applyMove("given-four", givenOver, 0, { type: "give", piece: 0 }) as { error: string })
        .error === "Game is over",
    "given-four: 終局後拒否"
  );

  const fiveOver: FiveFormsOnlineState = {
    ...initialFiveForms(),
    starterSeat: 0,
    phase: "game-over",
    result: { winner: 0, reason: "capture" },
  };
  assert(
    "error" in
      applyMove("five-forms", fiveOver, 0, {
        type: "five-forms",
        move: { type: "pass", cardIndex: 0 },
      }),
    "five-forms: 終局後拒否"
  );

  const hasamiOver = {
    ...(createInitialState("hasami-shogi") as HasamiShogiOnlineState),
    phase: "game-over" as const,
    result: { winner: 0 as const, reason: "capture-lead" as const },
  };
  assert(
    "error" in
      applyMove("hasami-shogi", hasamiOver, 0, {
        type: "hasami-shogi",
        from: 0,
        to: 1,
      }),
    "hasami: 終局後拒否"
  );

  const brandubhOver: BrandubhOnlineState = {
    ...(createInitialState("brandubh") as BrandubhOnlineState),
    phase: "game-over",
    winner: 0,
    winReason: "king-captured",
  };
  assert(
    "error" in
      applyMove("brandubh", brandubhOver, 0, {
        type: "brandubh",
        from: 0,
        to: 1,
      }),
    "brandubh: 終局後拒否"
  );

  const senkaiOver: SenkaiSenkiOnlineState = {
    ...(createInitialState("senkai-senki") as SenkaiSenkiOnlineState),
    phase: "game-over",
    gameOver: true,
    winner: 0,
  };
  assert(
    "error" in
      applyMove("senkai-senki", senkaiOver, 0, {
        type: "senkai-senki",
        pieceId: 0,
        action: { kind: "shoot" },
      }),
    "senkai: 終局後拒否"
  );

  const morrisOver: NineMensMorrisOnlineState = {
    ...(createInitialState("nine-mens-morris") as NineMensMorrisOnlineState),
    phase: "game-over",
    over: true,
    winners: [0],
  };
  assert(
    "error" in
      applyMove("nine-mens-morris", morrisOver, 0, {
        type: "nine-mens-morris",
        point: 0,
      }),
    "morris: 終局後拒否"
  );
}

// --- シェア四目 2×2（上級ルール） ---
{
  const base = initialGivenFour({ squareWins: true });
  const board = base.board.slice();
  board[0] = 0;
  board[1] = 2;
  board[4] = 4;
  const state = fromGivenFourCore({
    ...base,
    board,
    pool: base.pool.filter((p) => ![0, 2, 4, 6].includes(p)),
    holding: 6,
    phase: "place",
    current: 0,
    ply: 3,
    squareWins: true,
  });
  const won = applyMove("given-four", state, 0, { type: "place", index: 5 });
  assert(!("error" in won), "2×2 置き");
  if ("error" in won) throw new Error("unreachable");
  const after = won.state as GivenFourOnlineState;
  assert(after.phase === "game-over", "2×2 で決着");
  assert(after.result?.kind === "win", "2×2 勝ち");
  assert(
    after.result?.kind === "win" && after.result.line.cells.join(",") === "0,1,4,5",
    "2×2 の線"
  );
}

// --- 五路: 先手席抽選・札交換 ---
{
  const seats = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const s = createInitialState("five-forms") as FiveFormsOnlineState;
    assert(s.starterSeat === 0 || s.starterSeat === 1, "starterSeat");
    seats.add(s.starterSeat);
    assert(s.current === 0, "盤上の先手は常に player 0");
  }
  assert(seats.has(0) && seats.has(1), "先手席が抽選で両方出る");

  // play 時の札交換（使った札が場札になる）
  const opening = createInitialState("five-forms") as FiveFormsOnlineState;
  const { phase: _p, starterSeat, ...core } = opening;
  const legal = fiveFormsMoves(core);
  const play = legal.find((m) => m.type === "play");
  assert(play && play.type === "play", "初手に play");
  const seat = seatForFiveFormsRole(0, starterSeat);
  const used = opening.hands[0][play!.cardIndex];
  const after = applyMove("five-forms", opening, seat, {
    type: "five-forms",
    move: play!,
  });
  assert(!("error" in after), "五路 play");
  if ("error" in after) throw new Error("unreachable");
  const next = after.state as FiveFormsOnlineState;
  assert(next.shared === used, "使った札が場札へ（札交換）");
  assert(next.hands[0][play!.cardIndex] === opening.shared, "場札が手札へ");

  // pass（盤を味方で埋め行き先が無い局面）での札交換
  const cellCount = FF_SIZE * FF_SIZE;
  const passBoard = Array.from({ length: cellCount }, (_, i) =>
    i === Math.floor(cellCount / 2)
      ? { player: 0 as const, kind: "master" as const }
      : { player: 0 as const, kind: "student" as const }
  );
  const passOnly: FiveFormsOnlineState = {
    ...initialFiveForms(),
    board: passBoard,
    hands: [
      ["thrust", "rock"],
      ["storm", "leap"],
    ],
    shared: "bound",
    current: 0,
    starterSeat: 0,
    phase: "playing",
    result: null,
    ply: 0,
    starter: 0,
  };
  const { phase: _ph, starterSeat: _ss, ...passCore } = passOnly;
  const passMoves = fiveFormsMoves(passCore);
  assert(passMoves.every((m) => m.type === "pass"), "pass のみの局面");
  const swapped = applyMove("five-forms", passOnly, 0, {
    type: "five-forms",
    move: { type: "pass", cardIndex: 0 },
  });
  assert(!("error" in swapped), "札交換 pass");
  if ("error" in swapped) throw new Error("unreachable");
  const afterPass = swapped.state as FiveFormsOnlineState;
  assert(afterPass.shared === "thrust", "pass で手札が場へ");
  assert(afterPass.hands[0][0] === "bound", "pass で場札が手札へ");
}

console.log("online-public-6-review.test.ts: ok");
