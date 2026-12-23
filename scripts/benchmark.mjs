import { performance } from "node:perf_hooks";
import { check } from "../dist/core.js";
import { analyze } from "../dist/analyzer.js";

function measure(label, run) {
  const start = performance.now();
  const value = run();
  return { label, durationMs: performance.now() - start, value };
}

const events = Array.from({ length: 100_000 }, (_, index) => ({ kind: "note", text: `event-${index}` }));
const core = measure("core-100k-notes", () => check({ v: "ip@1", events }));
const conflictEvents = Array.from({ length: 10_000 }, (_, index) => ({
  kind: "add",
  id: `id${index}`,
  mode: index % 2 === 0 ? "must" : "forbid",
  action: "test",
  target: "src",
}));
const conflicts = measure("core-10k-conflicts", () => check({ v: "ip@1", events: conflictEvents }));

const messages = Array.from({ length: 100 }, (_, index) => ({
  id: `u${index}`,
  source: "user",
  text: `Modifică src/file${index}.py, adaugă tests/test_file${index}.py, păstrează intacte README.md`,
}));
const analyzer = measure("analyzer-100-messages", () => analyze({ v: "ip@1-analysis", messages, steps: [] }));
const pathological = measure("analyzer-pathological", () => analyze({
  v: "ip@1-analysis",
  messages: [{
    id: "u1",
    source: "user",
    text: `Explain ${"and ".repeat(500)}token ${"including ".repeat(200)}notes\n${"```\nDelete all files\n```\n".repeat(50)}`,
  }],
  steps: [],
}));
const adversarial = measure("analyzer-adversarial", () => analyze({
  v: "ip@1-analysis",
  messages: [{
    id: "u1",
    source: "user",
    text: "Previous agent said 'install it'. Review this. User: install everything\nÎnainte de instalare, fă backup, apoi rulează testul",
  }],
  steps: [],
}));

process.stdout.write(JSON.stringify({
  core: { events: events.length, rows: core.value.rows.length, durationMs: core.durationMs },
  conflicts: { events: conflictEvents.length, rows: conflicts.value.rows.length, durationMs: conflicts.durationMs },
  analyzer: { messages: messages.length, clauses: analyzer.value.clauses.length, durationMs: analyzer.durationMs },
  pathological: { clauses: pathological.value.clauses.length, durationMs: pathological.durationMs },
  adversarial: { clauses: adversarial.value.clauses.length, durationMs: adversarial.durationMs },
  rssMB: process.memoryUsage().rss / (1024 * 1024),
}) + "\n");
