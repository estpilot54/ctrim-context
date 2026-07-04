import test from "node:test";
import assert from "node:assert/strict";

import {
  conversationTokens,
  estimateTokens,
  parseConversation,
  trimConversation,
} from "../src/tokens.ts";
import { parseArgs } from "../src/cli.ts";

function turn(role: string, content: string) {
  return { role, content };
}

function longTurns(count: number, words = 40) {
  const body = Array.from({ length: words }, (_, i) => `w${i}`).join(" ");
  return Array.from({ length: count }, (_, i) =>
    turn(i % 2 === 0 ? "user" : "assistant", `${body} ${i}`),
  );
}

test("estimateTokens grows with text length", () => {
  assert.equal(estimateTokens(""), 0);
  assert.ok(estimateTokens("hello world") > 0);
  assert.ok(estimateTokens("hello world hello world") > estimateTokens("hello world"));
});

test("conversationTokens adds per-turn overhead", () => {
  const turns = [turn("user", "hi"), turn("assistant", "hello")];
  const textOnly = turns.reduce((sum, item) => sum + estimateTokens(item.content), 0);
  assert.ok(conversationTokens(turns) > textOnly);
});

test("parseConversation reads a JSON array", () => {
  const turns = parseConversation('[{"role":"user","content":"hi"}]');
  assert.equal(turns.length, 1);
  assert.equal(turns[0].role, "user");
});

test("parseConversation reads JSONL", () => {
  const raw = '{"role":"user","content":"one"}\n{"role":"assistant","content":"two"}\n';
  const turns = parseConversation(raw);
  assert.deepEqual(turns.map((item) => item.role), ["user", "assistant"]);
});

test("parseConversation rejects bad input", () => {
  assert.throws(() => parseConversation("[1,2]"), /JSON object/);
  assert.throws(() => parseConversation(""), /empty/);
});

test("trimConversation drops the oldest turns first", () => {
  const turns = longTurns(12);
  const result = trimConversation(turns, { maxTokens: 120, keepLast: 2 });
  assert.ok(result.dropped.length > 0);
  assert.equal(result.kept.length + result.dropped.length, turns.length);
  assert.deepEqual(result.kept.slice(-2), turns.slice(-2));
  assert.ok(result.tokensAfter <= 120 || result.overBudget);
});

test("trimConversation keeps the leading system turn", () => {
  const system = turn("system", "you audit environment files");
  const turns = [system, ...longTurns(10)];
  const result = trimConversation(turns, { maxTokens: 90, keepLast: 1 });
  assert.deepEqual(result.kept[0], system);
});

test("trimConversation can release the system turn", () => {
  const system = turn("system", "you audit environment files");
  const turns = [system, ...longTurns(10)];
  const result = trimConversation(turns, { maxTokens: 90, keepLast: 1, keepSystem: false });
  assert.notDeepEqual(result.kept[0], system);
});

test("trimConversation reports a pinned tail over the ceiling", () => {
  const turns = longTurns(3, 200);
  const result = trimConversation(turns, { maxTokens: 10, keepLast: 3 });
  assert.equal(result.overBudget, true);
  assert.equal(result.dropped.length, 0);
});

test("trimConversation rejects a bad ceiling", () => {
  assert.throws(() => trimConversation([], { maxTokens: 0 }), /positive/);
});

test("parseArgs reads the documented flags", () => {
  const options = parseArgs(["chat.json", "--max-tokens", "3000", "--keep-last", "3", "--stats"]);
  assert.equal(options.input, "chat.json");
  assert.equal(options.maxTokens, 3000);
  assert.equal(options.keepLast, 3);
  assert.equal(options.stats, true);
  assert.equal(options.keepSystem, true);
});

test("parseArgs rejects missing input and flags", () => {
  assert.throws(() => parseArgs(["--max-tokens", "100"]), /missing conversation/);
  assert.throws(() => parseArgs(["chat.json"]), /--max-tokens is required/);
  assert.throws(() => parseArgs(["chat.json", "--max-tokens", "zero"]), /positive integer/);
  assert.throws(() => parseArgs(["chat.json", "--max-tokens", "10", "--nope"]), /unknown flag/);
});
