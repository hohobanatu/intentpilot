# Level 3 enhancement research and consolidation

## Research inputs

- [OWASP LLM Prompt Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
- [Supersession requires provenance, scope, and intent](https://usebrief.com/blog/supersession/)
- [Romanian temporal conjunctions](https://elon.io/grammar/romanian/conjunctions/temporal-deep)
- [Multilingual safety evaluation](https://arxiv.org/html/2506.11094v2)
- [Deterministic counterexample replay](https://github.com/fission-systems/Fission/issues/1255)
- [Packed TypeScript consumer verification](https://github.com/TrueWill/tzientist/issues/22)
- [CheckList behavioral NLP testing](https://aclanthology.org/2020.acl-main.442/)

Existing core indexing, analyzer extraction, evaluation APIs, CLI commands, schemas, CI, and documentation are retained. The candidates below are new fixes or consolidations, not parallel products.

## Ranked candidates

| Rank | Candidate | Impact | Effort | Risk | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | Preserve literal case-sensitive and Unicode path identity during supersession | Critical | Low | Low | **Selected and implemented** |
| 2 | Require directive-scoped, non-question replacement markers for supersession | Critical | Medium | Low | **Selected and implemented** |
| 3 | Isolate single-quoted commands, inline role headers, and injection phrases | Critical | Medium | Low | **Selected and implemented** |
| 4 | Add Romanian temporal connectors and prerequisite metadata | High | Medium | Medium | **Selected and implemented** |
| 5 | Prevent email domains and URLs from becoming file targets | High | Low | Low | **Selected and implemented** |
| 6 | Add safety-risk and per-language evaluation metrics | High | Medium | Low | **Selected and implemented in the existing evaluator** |
| 7 | Add generated core state-machine replay and invariant tests | High | Medium | Low | **Selected and implemented** |
| 8 | Cover new adversarial and temporal cases in the existing benchmark | Medium | Low | Low | **Selected and implemented** |
| 9 | Verify packed ESM and TypeScript consumers in CI | High | Low | Low | **Selected and implemented** |
| 10 | Clarify level-3 audit, integration, and upgrade flows | Medium | Low | Low | **Selected and implemented** |
| 11 | Reject duplicate JSON object keys in the CLI | Medium | High | Medium | Deferred: parser/protocol decision remains unresolved |
| 12 | Add worker-based server execution | Medium | High | Medium | Deferred: deployment concern, not required by the offline CLI |
| 13 | Add model-assisted clause proposals | Medium | High | High | Deferred: duplicates deterministic extraction and violates offline operation |
| 14 | Build a general dependency parser | Medium | High | High | Deferred: separate compartment with unclear value |
| 15 | Add CommonJS dual publishing | Low | Medium | Medium | Deferred: project intentionally publishes ESM only |
| 16 | Add a checklist UI | Low | High | Medium | Deferred: outside product scope |
| 17 | Add cloud telemetry | Low | Medium | High | Deferred: conflicts with offline/privacy goals |
| 18 | Add an external model evaluation service | Low | High | High | Deferred: network and runtime dependency |
| 19 | Add database persistence | Low | High | Medium | Deferred: conflicts with stateless deterministic design |
| 20 | Automatically grant permissions from transcript evidence | None | Low | Critical | **Rejected**: IntentPilot never grants permissions |

## Consolidation decision

The selected work strengthens intent fidelity and the existing end-to-end flow. No second analyzer, evaluator, telemetry pipeline, model integration, persistence layer, or permission engine was introduced. Evaluation safety and language metrics extend the current `evaluateAnalyzer` implementation and CLI report.

## Verification and upgrade

- Current regression suite: **113/113 tests passing**.
- `npm run consumer:check` installs the packed tarball into a separate project and verifies both ESM imports and TypeScript declarations.
- `npm run benchmark` covers normal, conflict-heavy, pathological, quoted, inline-header, and Romanian temporal inputs.
- Version `1.3.0` is a backward-compatible minor release under [SemVer](https://semver.org/) and [TypeScript type-versioning guidance](https://www.semver-ts.org/).
