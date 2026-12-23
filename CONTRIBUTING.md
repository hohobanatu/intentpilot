# Contributing

## Setup

```bash
npm ci
npm run typecheck
npm test
```

## Required checks

```bash
npm run verify
npm run benchmark
```

Keep runtime dependencies at zero unless a maintainer explicitly approves a protocol change. Preserve exact CLI JSON output and exit codes. Add regression tests for every analyzer or core behavior change, including paired controls and adversarial inputs.

## Releases

Use SemVer. Bug fixes are patch releases, backward-compatible features are minor releases, and incompatible API or schema changes require a major release. Update `CHANGELOG.md`, schemas, documentation, and the lockfile together.
