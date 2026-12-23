# Changelog

## 1.2.0

### Fixed
- Fenced commands and pasted role-header lines no longer become actionable directives.
- Temporal prepositions no longer create duplicate requirements; incorrect prerequisite ordering produces `wrong_sequence` risks.
- English repair/resolve paraphrases canonicalize consistently with fix.
- Bearer, platform-token, and private-key diagnostics are redacted.

### Added
- Validated `evaluate` CLI command and evaluation input/output schemas.
- Seeded metamorphic replay tests and pathological-input benchmarks.
- Packed-tarball external ESM consumer verification in CI and `npm run verify`.
- Expanded level-2 audit and 20-candidate enhancement research.

### Changed
- Package version increased to `1.2.0`; frozen core and analyzer protocol versions remain unchanged.

## 1.1.0

### Fixed
- Analyzer extraction for coordinated Romanian and English directives, protected targets, conditional approvals, and distinct paths.
- Quadratic core conflict detection.
- Broken `intentpilot/core` and `intentpilot/analyzer` package subpaths.
- CLI internal errors being mislabeled as invalid analyzer input.

### Added
- Bounded CLI input streaming and analyzer resource limits.
- Typed evaluation metrics and analyzer snapshot diffs.
- Secret redaction, replay/metamorphic tests, and performance benchmark.
- CI, Dependabot, PR template, and expanded documentation.

### Changed
- Development dependencies updated to TypeScript `^5.9.3` and `@types/node` `^22.20.8`.
- Package version increased to `1.1.0`; runtime dependencies remain zero.
