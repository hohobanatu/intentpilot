# IntentPilot

Deterministic bilingual (English/Romanian) request coverage and change analyzer for coding agents.

IntentPilot helps orchestrators verify that coding-agent plans cover user requirements—especially prohibitions, protected files, and multi-step constraints—before work begins and before final responses are sent.

## Features

- **Frozen core (`ip@1`)**: event-sourced tracking of requested changes, revisions, plan-step mappings, and proof results. The core has no I/O, clock, randomness, or runtime dependencies.
- **Bilingual analyzer (`ip@1-analysis`)**: offline rule-based clause extraction for English and Romanian, including diacritic variants, coordinated directives, protected targets, and untrusted-source marking.
- **Evaluation API and CLI**: precision/recall metrics, deterministic snapshot diffs, and validated labeled-case evaluation.
- **Hardened CLI**: bounded input streaming, strict arguments, and stable JSON error contracts.

## Requirements

- Node.js >= 22
- TypeScript and `@types/node` as development dependencies only
- Zero runtime dependencies

## Install and build

```bash
npm ci
npm run build
```

The build creates `dist/cli.js`, `dist/index.js`, subpath entry points, declarations, and `dist/schemas`.

## CLI

### Core check

```bash
node dist/cli.js check --input input.json
```

Input:

```json
{"v":"ip@1","events":[{"kind":"add","id":"a","mode":"must","action":"test","target":"src"},{"kind":"map","id":"a","step":"s1"},{"kind":"proof","id":"a","rev":1,"result":"pass"}]}
```

Output is one compact JSON line:

```json
{"v":"ip@1","outcome":"complete","rows":[{"id":"a","rev":1,"status":"proven"}],"ignored":0}
```

Exit codes:

| Code | Meaning | stdout |
| --- | --- | --- |
| 0 | Valid input | Result object |
| 2 | I/O or internal error | `{"error":"IO_OR_INTERNAL"}` |
| 3 | Invalid JSON, schema, sequence, or oversized input | `{"error":"INVALID_INPUT"}` |

The default CLI input limit is 256 MiB. Override it for a controlled workload:

```bash
node dist/cli.js check --input input.json --max-input-bytes 1048576
```

### Analyzer

```bash
node dist/cli.js analyze --input input.json
```

Input:

```json
{"v":"ip@1-analysis","messages":[{"id":"u1","source":"user","text":"Add tests and do not modify README.md"}],"steps":[{"id":"s1","text":"Add unit tests"}]}
```

Output contains `clauses`, `links`, `gaps`, `questions`, and `risks`. Attachment, tool, and assistant sources are marked untrusted and cannot become user directives.

### Evaluate labeled cases

```bash
node dist/cli.js evaluate --input evaluation.json
```

The input uses `v: "ip@1-evaluation"` and a `cases` array. Each case contains an `id`, an analyzer `input`, and expected clause labels under `expected.clauses`. Optional `lang` and `expected.risks` labels enable per-language and safety-risk metrics. The command returns clause, safety, and per-language metrics plus per-case failures. Schemas are in `dist/schemas/evaluation.input.schema.json` and `dist/schemas/evaluation.output.schema.json`.

Fenced code blocks, quoted commands, pasted role-header lines, and explicit injection phrases are treated as untrusted content, not as new user instructions. Email domains are not file targets. Explicit `before`/`after` requirements, including Romanian temporal connectors, can produce `wrong_sequence` risks when the plan is ordered incorrectly.

## Library

```typescript
import { check, analyze, evaluateAnalyzer, diffAnalyzerOutputs } from "intentpilot";
import { check as coreCheck } from "intentpilot/core";
import { analyze as analyzeText } from "intentpilot/analyzer";

const result = check({
  v: "ip@1",
  events: [
    { kind: "add", id: "a", mode: "must", action: "test", target: "src" },
    { kind: "map", id: "a", step: "s1" },
    { kind: "proof", id: "a", rev: 1, result: "pass" },
  ],
});

const analysis = analyze({
  v: "ip@1-analysis",
  messages: [{ id: "u1", source: "user", text: "Fix the bug and add tests" }],
  steps: [{ id: "s1", text: "Fix bug in parser" }],
});
```

Evaluation cases use expected clause labels; matching is deterministic and field-based:

```typescript
const report = evaluateAnalyzer([
  {
    id: "case-1",
    input: analysisInput,
    expected: { clauses: [{ action: "fix" }, { action: "add" }] },
  },
]);
console.log(report.clauses.precision, report.clauses.recall);
```

`diffAnalyzerOutputs(before, after)` reports added, removed, and changed clauses, links, gaps, questions, and risks. `serializeAnalyzerOutput(output)` provides stable snapshot serialization.

## Development and verification

```bash
npm run typecheck
npm test
npm run audit:runtime
npm run pack:check
npm run consumer:check
npm run benchmark
npm run verify
```

`npm test` builds first through `pretest`. CI runs typecheck, tests, runtime audit, package dry-run, an external packed-tarball ESM consumer check, and benchmark. `npm run verify` includes the consumer check.

## Resource limits

The core accepts up to 100,000 events with the frozen field limits. The analyzer additionally bounds messages, steps, and text length; see `src/analyzer/types.ts` for exact constants. These limits are resource safeguards, not semantic normalization.

## Documentation

- [Audit and resolved findings](AUDIT.md)
- [Research-backed enhancement priority](ENHANCEMENTS.md)
- [Integration guide](INTEGRATION.md)
- [Limitations](LIMITATIONS.md)
- [Changelog](CHANGELOG.md)
- [Security policy](SECURITY.md)

## License

MIT
