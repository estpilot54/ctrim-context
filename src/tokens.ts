import { readFileSync } from "node:fs";

export type Turn = {
  role?: string;
  content?: unknown;
  [key: string]: unknown;
};

export type TrimOptions = {
  maxTokens: number;
  keepSystem?: boolean;
  keepLast?: number;
};

export type TrimResult = {
  kept: Turn[];
  dropped: Turn[];
  tokensBefore: number;
  tokensAfter: number;
  overBudget: boolean;
};

const CHARS_PER_TOKEN = 4;
const WORD_COST = 0.25;
const TURN_OVERHEAD = 4;

export function turnText(turn: Turn): string {
  const content = turn.content;
  if (typeof content === "string") return content;
  if (content === undefined || content === null) return "";
  return JSON.stringify(content);
}

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  const words = trimmed.split(/\s+/).length;
  return Math.max(1, Math.ceil(trimmed.length / CHARS_PER_TOKEN + words * WORD_COST));
}

export function conversationTokens(turns: Turn[]): number {
  let total = 0;
  for (const turn of turns) {
    total += estimateTokens(turnText(turn)) + TURN_OVERHEAD;
  }
  return total;
}

function asTurn(value: unknown): Turn {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("each turn must be a JSON object");
  }
  return value as Turn;
}

export function parseConversation(raw: string): Turn[] {
  const text = raw.trim();
  if (text.length === 0) throw new Error("conversation input is empty");
  if (text.startsWith("[")) {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error("expected a JSON array of turns");
    return parsed.map(asTurn);
  }
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines.map((line, index) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`invalid JSONL at line ${index + 1}`);
    }
    return asTurn(parsed);
  });
}

export function loadConversation(path: string): Turn[] {
  return parseConversation(readFileSync(path, "utf8"));
}

export function trimConversation(turns: Turn[], options: TrimOptions): TrimResult {
  const maxTokens = options.maxTokens;
  if (!Number.isFinite(maxTokens) || maxTokens <= 0) {
    throw new Error("maxTokens must be a positive number");
  }
  const keepSystem = options.keepSystem ?? true;
  const keepLast = Math.max(1, options.keepLast ?? 1);
  const pinned: Turn[] =
    keepSystem && turns.length > 0 && turns[0].role === "system" ? [turns[0]] : [];
  const kept: Turn[] = [...pinned, ...turns.slice(pinned.length)];
  const dropped: Turn[] = [];
  const tokensBefore = conversationTokens(turns);
  while (conversationTokens(kept) > maxTokens && kept.length - pinned.length > keepLast) {
    dropped.push(kept.splice(pinned.length, 1)[0]);
  }
  const tokensAfter = conversationTokens(kept);
  return { kept, dropped, tokensBefore, tokensAfter, overBudget: tokensAfter > maxTokens };
}
