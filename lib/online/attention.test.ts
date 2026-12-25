import assert from "node:assert/strict";
import { attentionTitle, onlineAttention } from "./attention";

const base = { phase: "playing", isSpectating: false, isMyTurn: false, isHost: true, canStart: false } as const;
assert.equal(onlineAttention(base), null);
assert.equal(onlineAttention({ ...base, isMyTurn: true }), "your-turn");
assert.equal(onlineAttention({ ...base, isMyTurn: true, isSpectating: true }), null);
assert.equal(onlineAttention({ ...base, phase: "finished", isMyTurn: true }), "finished");
assert.equal(onlineAttention({ ...base, phase: "waiting" }), null);
assert.equal(onlineAttention({ ...base, phase: "waiting", canStart: true }), "opponent-joined");
assert.equal(onlineAttention({ ...base, phase: "waiting", canStart: true, isHost: false }), null);
assert.equal(onlineAttention({ ...base, phase: "idle", canStart: true }), null);
assert.equal(attentionTitle("your-turn", false), "● あなたの番です");
assert.equal(attentionTitle("your-turn", true), "● Your turn");
