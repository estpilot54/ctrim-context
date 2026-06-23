import { loadConversation, trimConversation } from "./tokens.ts";
import type { Turn } from "./tokens.ts";

type CliOptions = {
  input: string;
  maxTokens: number;
  keepLast: number;
  keepSystem: boolean;
  stats: boolean;
};

const USAGE = [
  "usage: ctrim <chat.json|chat.jsonl> --max-tokens <n> [options]",
  "",
  "options:",
  "  --max-tokens <n>  token ceiling for the kept conversation (required)",
  "  --keep-last <n>   always keep the n most recent turns (default 1)",
  "  --drop-system     allow the leading system turn to be trimmed",
  "  --stats           print a summary to stderr",
].join("\n");

function positiveInt(flag: string, value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} expects a positive integer`);
  }
  return parsed;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    input: "",
    maxTokens: 0,
    keepLast: 1,
    keepSystem: true,
    stats: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--max-tokens") {
      i += 1;
      options.maxTokens = positiveInt("--max-tokens", argv[i]);
    } else if (arg === "--keep-last") {
      i += 1;
      options.keepLast = positiveInt("--keep-last", argv[i]);
    } else if (arg === "--drop-system") {
      options.keepSystem = false;
    } else if (arg === "--stats") {
      options.stats = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    } else if (options.input === "") {
      options.input = arg;
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }
  if (options.input === "") throw new Error("missing conversation file");
  if (options.maxTokens === 0) throw new Error("--max-tokens is required");
  return options;
}

export function run(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`ctrim: ${(error as Error).message}`);
    console.error(USAGE);
    return 1;
  }
  let turns: Turn[];
  try {
    turns = loadConversation(options.input);
  } catch (error) {
    console.error(`ctrim: ${(error as Error).message}`);
    return 1;
  }
  const result = trimConversation(turns, {
    maxTokens: options.maxTokens,
    keepLast: options.keepLast,
    keepSystem: options.keepSystem,
  });
  if (options.stats) {
    console.error(`turns: ${turns.length} -> ${result.kept.length} (dropped ${result.dropped.length})`);
    console.error(`tokens: ${result.tokensBefore} -> ${result.tokensAfter} (ceiling ${options.maxTokens})`);
  }
  process.stdout.write(`${JSON.stringify(result.kept, null, 2)}\n`);
  return result.overBudget ? 2 : 0;
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("cli.ts")) {
  process.exitCode = run(process.argv.slice(2));
}
