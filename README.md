# IntentPilot

Deterministic bilingual (English/Romanian) request coverage and change analyzer for coding agents.

IntentPilot helps orchestrators verify that coding-agent plans actually cover all user requirements —
especially prohibitions, protected files, and multi-step constraints — before work begins and before
final responses are sent.

## Features

- **Track A — Frozen core (`ip@1`)**: A deterministic, event-sourced state machine for tracking
  requested changes, their revisions, mappings to plan steps, and proof results. Fully specified,
  zero dependencies, 52/52 tests passing.
- **Track B — Bilingual analyzer (`ip@1-analysis`)**: Offline rule-based clause extraction for
  English and Romanian (including diacritics, mixed-language text, and common typo variants).
  Extracts requirements with provenance, links them to plan steps, and reports gaps, questions,
  and risks.

## Requirements

- Node.js >= 22
- TypeScript (dev dependency only)
- Zero runtime dependencies

## Installation

```bash
npm ci
npm run build
```

This produces `dist/cli.js` and `dist/index.js`.

## CLI Usage

### Core check

```bash
node dist/cli.js check --input input.json
```

Input (`input.json`):

```json
{"v":"ip@1","events":[{"kind":"add","id":"a","mode":"must","action":"test","target":"src"},{"kind":"map","id":"a","step":"s1"},{"kind":"proof","id":"a","rev":1,"result":"pass"}]}
```

Output (single compact JSON line):

```json
{"v":"ip@1","outcome":"complete","rows":[{"id":"a","rev":1,"status":"proven"}],"ignored":0}
```

Exit codes:
- `0` — valid input (regardless of outcome)
- `2` — I/O or internal error: `{"error":"IO_OR_INTERNAL"}`
- `3` — invalid input: `{"error":"INVALID_INPUT"}`

### Analyze

```bash
node dist/cli.js analyze --input input.json
```

Input:

```json
{"v":"ip@1-analysis","messages":[{"id":"u1","source":"user","text":"Add tests and do not modify README.md"}],"steps":[{"id":"s1","text":"Add unit tests"}]}
```

Output: JSON object with `clauses`, `links`, `gaps`, `questions`, `risks`.

## Library Usage

```typescript
import { check, analyze } from "intentpilot";

// Core
const result = check({
  v: "ip@1",
  events: [
    { kind: "add", id: "a", mode: "must", action: "test", target: "src" },
    { kind: "map", id: "a", step: "s1" },
    { kind: "proof", id: "a", rev: 1, result: "pass" },
  ],
});
console.log(result.outcome); // "complete"

// Analyzer
const analysis = analyze({
  v: "ip@1-analysis",
  messages: [{ id: "u1", source: "user", text: "Fix the bug and add tests" }],
  steps: [{ id: "s1", text: "Fix bug in parser" }],
});
console.log(analysis.gaps); // Detects missing test coverage
```

## Development

```bash
npm run build       # Compile TypeScript to dist/
npm run typecheck   # Type-check without emitting
npm test            # Run all tests
```

## Project Structure

```
src/
  core/           # Track A: frozen ip@1 state machine
    types.ts      # Type definitions
    validate.ts   # Input validation
    engine.ts     # State machine logic
  analyzer/       # Track B: bilingual analyzer
    types.ts      # Type definitions
    lexicon.ts    # EN/RO vocabulary
    engine.ts     # Rule-based extraction
  cli.ts          # CLI entry point
  index.ts        # Library entry point
  schemas/        # JSON Schemas for all contracts
  test/           # Test suites
```

## License

MIT
