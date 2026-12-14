import test from "node:test";
import assert from "node:assert/strict";

import { conversationTokens, trimConversation } from "../src/tokens.ts";

function turn(role: string, content: string) {
  return { role, content };
}

function filler(count: number) {
  return Array.from({ length: count }, (_, i) =>
    turn(i % 2 === 0 ? "user" : "assistant", `note ${i} `.repeat(20)),
  );
}

test("system turn survives a tight ceiling", () => {
  const system = turn("system", "audit environment files only");
  const turns = [system, ...filler(8)];
  const result = trimConversation(turns, { maxTokens: 80, keepLast: 1 });
  assert.equal(result.kept[0], system);
  assert.ok(conversationTokens(result.kept) <= 80 || result.overBudget);
});

test("keepLast is honoured even when the budget is tiny", () => {
  const turns = filler(6);
  const result = trimConversation(turns, { maxTokens: 1, keepLast: 2 });
  assert.equal(result.kept.length, 2);
  assert.equal(result.overBudget, true);
});

test("a conversation already under budget is untouched", () => {
  const turns = [turn("user", "hi"), turn("assistant", "hello")];
  const result = trimConversation(turns, { maxTokens: 1000 });
  assert.equal(result.dropped.length, 0);
  assert.deepEqual(result.kept, turns);
});
