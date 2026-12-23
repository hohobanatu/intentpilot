# Changelog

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
