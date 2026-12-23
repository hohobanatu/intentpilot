# Level 2 enhancement research and consolidation

## Research inputs

- [OWASP LLM Prompt Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
- [Temporal information extraction research](https://homes.cs.washington.edu/~weld/papers/ling-aaai10.pdf)
- [CLI snapshot-testing guidance](https://jestjs.io/docs/snapshot-testing)
- [RFC 8259 JSON uniqueness guidance](https://www.rfc-editor.org/rfc/rfc8259.html)
- [Semantic Versioning for TypeScript types](https://www.semver-ts.org/)
- [Metamorphic and deterministic replay testing](https://www.cockroachlabs.com/blog/metamorphic-testing-the-database/)
- [CheckList behavioral NLP testing](https://aclanthology.org/2020.acl-main.442/)
- [Packed-package consumer smoke testing](https://github.com/dev-dami/zario/pull/109)

## Ranked candidates

Impact, effort, and risk are qualitative engineering estimates for this offline TypeScript project.

| Rank | Candidate | Impact | Effort | Risk | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | Isolate fenced commands and pasted role headers from directives | Critical | Medium | Low | **Selected and implemented** |
| 2 | Model temporal prerequisites and plan-order risks | Critical | Medium | Medium | **Selected and implemented** |
| 3 | Expose the existing evaluator through a validated CLI and schemas | High | Medium | Low | **Selected and implemented** |
| 4 | Harden target-scoped supersession and permission boundaries | High | Low | Low | **Selected and tested** |
| 5 | Preserve Unicode, spaced-path, and exact-offset provenance | High | Medium | Medium | **Selected and tested** |
| 6 | Add seeded metamorphic and deterministic replay regressions | High | Medium | Low | **Selected and implemented** |
| 7 | Expand privacy redaction for bearer, platform, and private-key secrets | High | Low | Low | **Selected and implemented** |
| 8 | Cover pathological inputs in the existing benchmark | High | Low | Low | **Selected and implemented** |
| 9 | Automate packed-tarball consumer verification in CI | High | Low | Low | **Selected and implemented** |
| 10 | Clarify end-to-end integration and upgrade flows | Medium | Low | Low | **Selected and implemented** |
| 11 | Reject duplicate JSON object keys in the CLI | Medium | High | Medium | Deferred: requires a parser/protocol decision; RFC 8259 leaves behavior unpredictable |
| 12 | Add worker-based server execution | Medium | High | Medium | Deferred: deployment concern, not needed for the offline CLI |
| 13 | Add model-assisted clause proposals | Medium | High | High | Deferred: would duplicate the deterministic analyzer and violate offline operation |
| 14 | Build a general dependency parser | Medium | High | High | Deferred: separate compartment with unclear value here |
| 15 | Add CommonJS dual publishing | Low | Medium | Medium | Deferred: project deliberately publishes ESM only |
| 16 | Add a checklist UI | Low | High | Medium | Deferred: explicitly outside the product scope |
| 17 | Add cloud telemetry | Low | Medium | High | Deferred: conflicts with offline/privacy goals |
| 18 | Add an external model evaluation service | Low | High | High | Deferred: network and runtime dependency |
| 19 | Add database persistence | Low | High | Medium | Deferred: conflicts with stateless deterministic design |
| 20 | Automatically grant permissions from transcript evidence | None | Low | Critical | **Rejected**: IntentPilot never grants permissions |

## Consolidation decision

The selected items strengthen the existing core, analyzer, CLI, evaluator, and release flow. No second analyzer, telemetry pipeline, model integration, persistence layer, or permission engine was introduced. The evaluator CLI calls the same `evaluateAnalyzer` implementation as the typed API.

## Verification and upgrade

- Current regression suite: **105/105 tests passing**.
- `npm run consumer:check` installs the actual packed tarball into a separate ESM project and exercises root and subpath imports.
- `npm run benchmark` covers 100,000 core notes, 10,000 conflicts, 100 bilingual messages, and pathological analyzer input.
- Version `1.2.0` is a backward-compatible minor release under [SemVer](https://semver.org/) and [TypeScript type-versioning guidance](https://www.semver-ts.org/).
