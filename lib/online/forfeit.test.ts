import assert from "node:assert/strict";
import { ABANDON_AFTER_MS, canAbandon, supportsForfeit, readForfeit, stateBeforeForfeit, withForfeit } from "./forfeit";
import { applyMove, createInitialState, turnSeatForState } from "./moves";
import { initialJiraiSecrets } from "./move-adapters/jirai-glico";
import { initialLimitedElementOnline } from "./move-adapters/limited-element";
import { projectGameStateForSeat } from "./project-state";
import { ONLINE_GAME_SLUGS } from "./types";

// どのゲームでも、盤面を変えずに終局にでき、元の盤面に戻せる
for (const slug of ONLINE_GAME_SLUGS) {
  let state;
  try {
    state = createInitialState(slug, { firstPlayer: 0 }, 2);
  } catch {
    continue; // 秘密情報と一緒に作るゲーム
  }
  state = JSON.parse(JSON.stringify(state)) as typeof state; // DB に保存した形
  const before = JSON.stringify(state);
  const ended = withForfeit(state, "resign", 1);
  assert.equal(ended.phase, "game-over", slug);
  assert.equal(turnSeatForState(slug, ended), null, slug);
  assert.deepEqual(applyMove(slug, ended, 0, { type: "place", index: 0 }), { error: "Game is over" }, slug);
  const forfeit = readForfeit(ended);
  assert.equal(forfeit?.seat, 1, slug);
  assert.deepEqual(stateBeforeForfeit(ended, forfeit!), JSON.parse(before), slug);
  assert.equal(readForfeit(state), null, slug);
}

// 手札を隠すゲームでも、終了の印が残り、相手の手札は出ない
const jirai = withForfeit(createInitialState("jirai-glico", {}, 2), "abandoned", 0);
const jiraiView = projectGameStateForSeat("jirai-glico", jirai, { ...initialJiraiSecrets(), mines: [[1, 2, 3], [4, 5, 6]] }, 0);
assert.equal(readForfeit(jiraiView)?.phase, "placement");
assert.deepEqual((jiraiView as { myMines?: number[] }).myMines, [1, 2, 3]);
assert.ok(!JSON.stringify(jiraiView).includes("[4,5,6]"));

const element = initialLimitedElementOnline();
const elementView = projectGameStateForSeat("limited-element", withForfeit(element.state, "resign", 0), element.secrets, 1);
assert.equal(readForfeit(elementView)?.kind, "resign");
assert.equal(elementView.phase, "game-over");

for (const count of [2, 3, 4, 5]) {
  assert.equal(supportsForfeit("abandoned", count), true);
  assert.equal(supportsForfeit("resign", count), count === 2);
}
const multi = createInitialState("nebula-link", { firstPlayer: 0 }, 3);
const abandoned = withForfeit(multi, "abandoned", 2);
assert.equal(readForfeit(abandoned)?.seat, 2);
assert.equal(turnSeatForState("nebula-link", abandoned), null);
assert.deepEqual(stateBeforeForfeit(abandoned, readForfeit(abandoned)!), multi);

const now = Date.parse("2026-12-25T12:00:00Z");
assert.equal(canAbandon(new Date(now - ABANDON_AFTER_MS + 1).toISOString(), now), false);
assert.equal(canAbandon(new Date(now - ABANDON_AFTER_MS).toISOString(), now), true);
assert.equal(canAbandon(new Date(now - ABANDON_AFTER_MS / 2).toISOString(), now), false);
assert.equal(canAbandon("", now), false);
