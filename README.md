# ctrim-context

Trims a chat transcript to a token ceiling by dropping the oldest turns. Written for
environment-audit runs where transcripts grow past the context window: the leading
system turn and the most recent exchange survive, everything older is discarded.

Token counts are estimated as characters divided by four plus a small per-word
correction. That is close enough for budgeting, but it is an approximation, not a
real tokenizer, so leave some headroom.

## Usage

node --experimental-strip-types src/cli.ts chat.json --max-tokens 3000 > trimmed.json

Input may be a JSON array of turns or newline-delimited JSON. Tests run with:

node --experimental-strip-types --test tests/
