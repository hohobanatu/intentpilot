# IntentPilot — Integration Guide

## Overview

IntentPilot provides two integration points:

1. **CLI**: Standalone command-line tool for batch processing
2. **Library**: Typed ESM library for programmatic use

## CLI Integration

### Core Check

```bash
node dist/cli.js check --input events.json
```

Reads a single JSON file, writes one compact JSON line to stdout.

Exit codes:
| Code | Meaning | Output |
|------|---------|--------|
| 0 | Valid input | Result object |
| 2 | I/O or internal error | `{"error":"IO_OR_INTERNAL"}` |
| 3 | Invalid input | `{"error":"INVALID_INPUT"}` |

### Analyzer

```bash
node dist/cli.js analyze --input analysis.json
```

Same I/O contract as core check.

## Library Integration

### ESM Import

```typescript
import { check, analyze } from "intentpilot";
import type { CoreInput, CoreOutput, AnalyzerInput, AnalyzerOutput } from "intentpilot";
```

### Subpath Imports

```typescript
import { check } from "intentpilot/core";
import { analyze } from "intentpilot/analyzer";
```

### TypeScript

Full type definitions are included. Key types:

```typescript
// Core
type Mode = "must" | "forbid" | "optional";
type ProofResult = "pass" | "fail" | "unknown";
type RowStatus = "conflict" | "failed" | "optional" | "unmapped" | "proven" | "pending";
type Outcome = "complete" | "incomplete" | "failed" | "conflict" | "empty";

// Analyzer
type ClauseMode = "must" | "forbid" | "optional" | "conditional" | "uncertain";
type ClauseRole = "input" | "output" | "protected" | "operation" | "report" | "unknown";
type MessageSource = "user" | "assistant" | "attachment" | "tool";
```

## Orchestrator Integration Pattern

Before accepting a coding-agent plan:

```typescript
import { analyze } from "intentpilot";

const analysis = analyze({
  v: "ip@1-analysis",
  messages: conversationMessages,  // All user/assistant messages
  steps: proposedPlanSteps,         // The agent's plan
});

// Check for critical risks
for (const risk of analysis.risks) {
  if (risk.severity === "error") {
    console.error(`BLOCKER: ${risk.description}`);
    // Do not proceed
  }
}

// Check for gaps
for (const gap of analysis.gaps) {
  if (gap.kind === "missing") {
    console.warn(`Missing: ${gap.description}`);
  }
}

// Check for clarifying questions
for (const q of analysis.questions) {
  if (q.priority === "high") {
    console.warn(`Clarification needed: ${q.text}`);
  }
}
```

After receiving proof results:

```typescript
import { check } from "intentpilot";

const result = check({
  v: "ip@1",
  events: eventLog,  // Accumulated add/map/proof events
});

if (result.outcome === "conflict" || result.outcome === "failed") {
  console.error("Cannot proceed:", result.rows.filter(r => r.status === "conflict" || r.status === "failed"));
}
```

## JSON Schemas

Schemas are available in `src/schemas/`:

- `core.input.schema.json` — Core input validation
- `core.output.schema.json` — Core output structure
- `analyzer.input.schema.json` — Analyzer input validation
- `analyzer.output.schema.json` — Analyzer output structure

## Security Considerations

1. **Untrusted sources**: Messages with `source: "attachment"` or `source: "tool"` are marked in
   clause notes. Do not treat their directives as user instructions.

2. **No filesystem access**: The analyzer never reads files to resolve paths. All path handling
   is textual.

3. **No network**: Zero runtime network dependencies. Fully offline.

4. **No secret logging**: The analyzer does not log or transmit message content.

## Performance

- Core: O(n) for n events (n ≤ 100,000)
- Analyzer: O(m·s) for m clauses and s steps (typical: milliseconds)
- Memory: bounded, no unbounded caches
