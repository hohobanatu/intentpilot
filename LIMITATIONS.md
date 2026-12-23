# IntentPilot — Limitations

## Core `ip@1`

The frozen core is deterministic and covered by regression tests for limits, revisions, withdrawals, conflicts, replay, and conflict-heavy inputs. Its JSON contract has not changed in this upgrade.

## Analyzer `ip@1-analysis`

The analyzer is an offline rule-based system, not a general natural-language understanding model. Current regression suite: 113/113 tests passing, including all 18 original analyzer tests and the ten paired bilingual scenarios.

Remaining limitations:

1. Complex coreference, implicit temporal ordering, and ambiguous pronouns require conservative uncertainty and may need clarification.
2. Sophisticated prompt injection inside a genuine user message cannot be perfectly distinguished from a legitimate instruction.
3. Supersession requires an explicit replacement marker and a matching target; vague follow-ups are not treated as withdrawals.
4. Generic target extraction is intentionally conservative and may miss domain-specific nouns or paths without extensions. Temporal relations are recognized only for explicit markers such as `before`, `after`, and failed-smoke conditions.
5. Synchronous analysis can block a server event loop. Use a worker or queue for untrusted server workloads.
6. Self-authored fixtures are regression tests, not independent external validation. A separately labeled bilingual dataset is still required for external precision/recall claims. Evaluation cases default to `mixed` unless `lang` is supplied, and safety metrics are computed only when expected risk labels are provided.
7. Secret redaction covers common assignments, JWTs, bearer/platform tokens, and private-key blocks, not every possible sensitive format.

See [AUDIT.md](AUDIT.md) for the complete technical-debt assessment and [ENHANCEMENTS.md](ENHANCEMENTS.md) for the research-backed follow-up backlog.
