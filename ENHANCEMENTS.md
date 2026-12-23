# Research-backed enhancement priority

Research inputs: [OWASP Node.js Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html), [Node.js package exports documentation](https://nodejs.org/api/packages.html), [ReDoS prevention guidance](https://www.regular-expressions.info/redos.html), [Semantic Versioning 2.0.0](https://semver.org/), and [CheckList behavioral testing for NLP](https://aclanthology.org/2020.acl-main.442/).

| Priority | Enhancement | Impact | Effort | Risk | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Restore analyzer correctness and safety | Critical | High | Medium | Implemented; 18/18 analyzer tests pass |
| 2 | Bound untrusted input and harden CLI errors | Critical | Medium | Low | Implemented with streaming limits and strict arguments |
| 3 | Make core conflict detection linear | High | Low | Low | Implemented with an action/target index |
| 4 | Repair package exports and published artifacts | High | Low | Low | Implemented entry points and schema copying |
| 5 | Add evaluation metrics and snapshot diffs | High | Medium | Low | Implemented in `evaluation.ts` |
| 6 | Redact secrets and enforce untrusted sources | High | Medium | Low | Implemented with security tests |
| 7 | Add replay, metamorphic, and performance checks | High | Medium | Low | Implemented in tests and `scripts/benchmark.mjs` |
| 8 | Reduce regex and matching pathological behavior | High | Medium | Medium | Implemented linear phrase scanning, bounded text, and canonical aliases |
| 9 | Automate CI and dependency upgrades | Medium | Low | Low | Added GitHub Actions, Dependabot, and updated dev dependencies |
| 10 | Improve release and integration documentation | Medium | Low | Low | Added audit, changelog, security, contribution, and integration guidance |

## Release decision

Version `1.1.0` is a backward-compatible minor release under SemVer: it fixes bugs and adds APIs without changing the frozen `ip@1` JSON contract. The analyzer contract remains `ip@1-analysis`; new limits are documented as resource safeguards. No runtime dependency was introduced.

## Follow-up research backlog

- Independently labeled EN/RO multi-turn dataset with precision/recall and per-language denominators.
- External mutation-testing runner and minimized counterexamples for future analyzer changes.
- Optional worker-based execution for server embeddings with hard CPU/time limits.
- Optional model-assisted proposals behind a pure interface; never required for offline results.
