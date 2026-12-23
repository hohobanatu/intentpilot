import { performance } from "node:perf_hooks";
import { check } from "../dist/core.js";
import { analyze } from "../dist/analyzer.js";

const events = Array.from({ length: 100_000 }, (_, index) => ({ kind: "note", text: `event-${index}` }));
const coreStart = performance.now();
const coreResult = check({ v: "ip@1", events });
const coreDuration = performance.now() - coreStart;

const messages = Array.from({ length: 100 }, (_, index) => ({
  id: `u${index}`,
  source: "user",
  text: `Modifică src/file${index}.py, adaugă tests/test_file${index}.py, păstrează intacte README.md`,
}));
const analyzerStart = performance.now();
const analyzerResult = analyze({ v: "ip@1-analysis", messages, steps: [] });
const analyzerDuration = performance.now() - analyzerStart;

process.stdout.write(JSON.stringify({
  core: { events: events.length, rows: coreResult.rows.length, durationMs: coreDuration },
  analyzer: { messages: messages.length, clauses: analyzerResult.clauses.length, durationMs: analyzerDuration },
  rssMB: process.memoryUsage().rss / (1024 * 1024),
}) + "\n");
