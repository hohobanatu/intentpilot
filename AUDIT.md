# IntentPilot audit

## Scope and baseline

Audited the TypeScript ESM library, CLI, frozen `ip@1` core, `ip@1-analysis` analyzer, tests, package metadata, schemas, and documentation. Baseline before this upgrade was 61/70 tests passing, with nine analyzer failures.

## Findings and resolutions

| Severity | Finding | Resolution |
| --- | --- | --- |
| High | Analyzer missed protected targets, coordinated prohibitions, output/report roles, ambiguous approvals, and path variants | Reworked span-preserving extraction, canonical EN/RO aliases, per-target clauses, and contradiction linking; all paired cases now pass |
| High | Core conflict detection was quadratic in the number of active IDs | Build a `Map` index keyed by action and target; conflict lookup is now constant-time on average |
| High | `intentpilot/core` and `intentpilot/analyzer` exports pointed to nonexistent files | Added real entry modules and verified both imports |
| High | CLI buffered files without a bound and analyzer inputs had no collection/text limits | Added bounded streaming reads, configurable byte limit, and analyzer collection/text limits |
| Medium | Analyzer caught every exception as `INVALID_INPUT`, hiding internal failures | Added `AnalyzerInputError` and distinct invalid-input/internal-error handling |
| Medium | Diagnostics could disclose secret-like target text | Added deterministic redaction for secret assignments and JWTs; diagnostics use redacted labels |
| Medium | No independent metric or snapshot-diff API existed | Added typed evaluation metrics and deterministic analyzer diffs |
| Medium | No repeatable performance or replay checks existed | Added conflict-heavy replay, immutability checks, metamorphic variants, and a benchmark command |
| Low | Tests required a manual build and package scripts were incomplete | Added clean builds, schema copying, `pretest`, verification, audit, pack, and benchmark scripts |
| Low | Upgrade and security processes were undocumented | Added CI, Dependabot, PR template, changelog, security policy, and contribution guide |

## Security posture

- Zero runtime dependencies; `npm audit --omit=dev` reports zero vulnerabilities.
- Core and analyzer perform no filesystem, network, clock, randomness, or global-state operations.
- CLI reads only the explicitly named input file and never executes input content.
- Non-user messages are marked as untrusted and cannot become `must` or `forbid` directives.
- Input size and analyzer text/collection limits reduce resource-exhaustion risk.

## Performance smoke result

`npm run benchmark` on the audit sandbox processed 100,000 core note events and 100 bilingual messages with 400 extracted clauses. Timings and RSS are environment-specific and are reported by the command rather than treated as a hard performance contract.

## Remaining technical debt

- The analyzer remains deterministic rule-based NLP, not a general semantic parser. Complex coreference, temporal logic, and adversarial prompt injection still require conservative abstention.
- Self-authored fixtures are regression tests, not external validation. An independently labeled bilingual evaluation set is still needed.
- JSON parsing and analysis are synchronous CPU work. The standalone CLI is appropriate for batch use; a server embedding should use a worker or queue for untrusted workloads.
- No third-party mutation-testing framework was added because the project intentionally has zero new dependencies. Regression tests cover the critical mutation targets directly.

## Level 2 audit addendum

The 90-test baseline was green, but adversarial probes found three release-blocking semantic gaps:

1. Fenced commands could become actionable targets when a fence followed prose.
2. A pasted `User:` header could be promoted into a real install directive.
3. `before install` could be interpreted as a second install requirement instead of a prerequisite relation.

These are fixed in the existing analyzer through untrusted-span isolation, temporal action filtering, exact-span preservation, and deterministic `before`/`after`/`condition` metadata. Plan-order violations now produce `wrong_sequence` risks. The level-2 suite also covers limited approvals, assistant-plan supersession, Unicode/spaced targets, evaluation CLI validation, expanded redaction, and seeded replay. Current result: **105/105 tests passing**.

Duplicate-key parser changes, worker deployment, model-assisted extraction, persistence, telemetry, and automatic permission grants were deliberately excluded from this release to avoid duplicate compartments or violate the offline/safety contract. See [ENHANCEMENTS.md](ENHANCEMENTS.md) for all 20 ranked candidates and deferral reasons.

## Level 3 audit addendum

The 105-test level-2 baseline was green, but multiperspective probes found intent-propagation defects across analyzer and evaluator flows:

- Case-insensitive and diacritic-folding target keys incorrectly superseded distinct paths.
- Questions and replacement markers in unrelated clauses could supersede requirements.
- Single-quoted commands and inline role headers could become mandatory actions.
- Email domains could be extracted as file targets.
- Romanian temporal connectors lacked prerequisite metadata.
- Evaluation reported clause accuracy but not safety-risk or per-language outcomes.

These are fixed within the existing analyzer and evaluator. Supersession now uses literal path identity and directive-scoped replacement metadata; untrusted quote/header/injection spans are isolated; Romanian temporal notes are preserved; domain-like targets are filtered; and evaluation reports include `safety` and `byLanguage` metrics with explicit denominators. Generated core event sequences now check replay, withdrawal, row-order, and outcome invariants. Current result: **113/113 tests passing**, with packed ESM and TypeScript consumer verification.
