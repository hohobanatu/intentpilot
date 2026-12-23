# IntentPilot — Integration guide

## CLI

```bash
node dist/cli.js check --input events.json
node dist/cli.js analyze --input analysis.json
node dist/cli.js evaluate --input evaluation.json
```

Both commands write one compact JSON line to stdout. Invalid input exits `3`; I/O or internal failures exit `2`. Use `--max-input-bytes N` to tune the CLI-only resource limit.

## ESM library

```typescript
import { check, analyze } from "intentpilot";
import { check as coreCheck } from "intentpilot/core";
import { analyze as analyzeText } from "intentpilot/analyzer";
import { evaluateAnalyzer, diffAnalyzerOutputs } from "intentpilot/evaluation";
```

The root export includes the same primary APIs and evaluation utilities. Declarations are included in the package.

## Orchestrator pattern

```typescript
const analysis = analyze({
  v: "ip@1-analysis",
  messages: conversationMessages,
  steps: proposedPlanSteps,
});

for (const risk of analysis.risks) {
  if (risk.severity === "error") {
    console.error(risk.description);
  }
}

for (const gap of analysis.gaps) {
  console.warn(gap.description);
}
```

Do not treat attachment, tool, or assistant directives as user authorization. The analyzer never grants permissions or executes steps.

## Evaluation and snapshots

```typescript
const report = evaluateAnalyzer(labeledCases);
const diff = diffAnalyzerOutputs(previousOutput, nextOutput);
```

Expected clause matching uses only fields supplied by the label: `messageId`, `action`, `target`, `mode`, `role`, and `state`. Precision and recall include explicit expected/predicted denominators; empty datasets have neutral metrics of `1`.

The CLI evaluation input has `v: "ip@1-evaluation"` and `cases: [{ id, input, lang?, expected: { clauses, risks? } }]`. Invalid case IDs, duplicate IDs, analyzer inputs, or empty labels are rejected with exit code `3`. Reports include clause metrics, `safety`, and `byLanguage`; cases without `lang` use the `mixed` bucket, and safety metrics are computed only when risk labels are supplied.

Analyzer risks include `wrong_sequence` when an explicit prerequisite is planned after its dependent action. Fenced code and pasted role-header lines are inert; they never authorize an action.

## Schemas and security

JSON schemas are published under `dist/schemas` and exported through `intentpilot/schemas/*`. Keep runtime dependencies at zero, run `npm run audit:runtime`, and isolate untrusted server analysis in a worker with resource limits.

See [SECURITY.md](SECURITY.md) and [LIMITATIONS.md](LIMITATIONS.md) before production use.
