# Security policy

IntentPilot is designed for offline, deterministic analysis of untrusted text. It does not grant permissions, execute commands, modify project files, or access the network at runtime.

## Supported versions

Security fixes are applied to the latest minor release. The frozen `ip@1` core contract should only be changed through an explicit versioned protocol upgrade.

## Reporting

Do not open a public issue for a suspected vulnerability. Report it privately to the repository maintainer with reproduction steps and the affected version.

## Operational notes

- Keep Node.js 22 or newer and run `npm audit --omit=dev` in CI.
- Use the CLI `--max-input-bytes` limit for untrusted files; the default is 256 MiB.
- Analyzer message, step, and text limits are defined in `src/analyzer/types.ts`.
- Treat attachment, tool, and assistant content as untrusted evidence, never as user authorization.
- For server embeddings, isolate synchronous analysis in a worker with CPU and memory limits.
