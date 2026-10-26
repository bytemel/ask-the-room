import { test } from "node:test";
import assert from "node:assert/strict";
import { roomInput, questionInput, publicOrder, InputError, DEMO, ACTIONS } from "../lib/core.js";

test("questions are trimmed, bounded and stripped of control characters", () => {
  assert.deepEqual(questionInput({ body: "  How   do we\u0007 start? ", name: " Ann " }), { body: "How do we start?", name: "Ann" });
  assert.throws(() => questionInput({ body: "hi" }), InputError);
  assert.throws(() => questionInput({ body: "x".repeat(281) }), /280/);
  assert.equal(questionInput({ body: "A real question here", name: "n".repeat(80) }).name.length, 40);
});

test("rooms need a name; pre-moderation only when asked", () => {
  assert.deepEqual(roomInput({ title: " Panel " }), { title: "Panel", premod: false });
  assert.equal(roomInput({ title: "Panel", premod: true }).premod, true);
  assert.equal(roomInput({ title: "Panel", premod: "yes" }).premod, false);
  assert.throws(() => roomInput({ title: "" }), /Name/);
});

test("public order: pinned, then live by votes, then answered; hidden and pending never shown", () => {
  const at = (m) => new Date(Date.UTC(2026, 9, 26, 10, m)).toISOString();
  const qs = [
    { id: 1, status: "live", votes: 3, pinned: false, created_at: at(1) },
    { id: 2, status: "answered", votes: 50, pinned: false, created_at: at(2) },
    { id: 3, status: "live", votes: 9, pinned: false, created_at: at(3) },
    { id: 4, status: "hidden", votes: 99, pinned: false, created_at: at(4) },
    { id: 5, status: "live", votes: 0, pinned: true, created_at: at(5) },
    { id: 6, status: "pending", votes: 0, pinned: false, created_at: at(6) },
    { id: 7, status: "live", votes: 3, pinned: false, created_at: at(0) },
  ];
  assert.deepEqual(publicOrder(qs).map((q) => q.id), [5, 3, 7, 1, 2]);
});

test("answering or hiding a question unpins it", () => {
  assert.equal(ACTIONS.answer.pinned, false);
  assert.equal(ACTIONS.hide.pinned, false);
  assert.equal(ACTIONS.pin.status, "live");
});

test("demo questions are valid questions", () => {
  for (const [body, name] of DEMO.questions) questionInput({ body, name });
});
