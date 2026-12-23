import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const temporary = mkdtempSync(join(tmpdir(), "intentpilot-consumer-"));

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
}

try {
  run("npm", ["pack", "--pack-destination", temporary]);
  const tarballName = readdirSync(temporary).find((name) => name.endsWith(".tgz"));
  if (!tarballName) throw new Error("npm pack did not produce a tarball");
  const consumer = join(temporary, "consumer");
  mkdirSync(consumer);
  writeFileSync(join(consumer, "package.json"), '{"type":"module","private":true}\n');
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", join(temporary, tarballName)], consumer);
  writeFileSync(join(consumer, "consumer.mjs"), `
import { check, analyze, evaluateAnalyzer } from "intentpilot";
import { check as coreCheck } from "intentpilot/core";
import { analyze as analyzeText } from "intentpilot/analyzer";
const coreInput = { v: "ip@1", events: [] };
if (check(coreInput).outcome !== "empty" || coreCheck(coreInput).outcome !== "empty") throw new Error("core import failed");
const input = { v: "ip@1-analysis", messages: [{ id: "u1", source: "user", text: "Add tests" }], steps: [] };
const output = analyze(input);
if (analyzeText(input).clauses.length !== output.clauses.length) throw new Error("analyzer import failed");
const report = evaluateAnalyzer([{ id: "smoke", input, expected: { clauses: [{ action: "add" }] } }]);
if (report.clauses.recall !== 1) throw new Error("evaluation import failed");
console.log("packed ESM consumer: ok");
`);
  run(process.execPath, ["consumer.mjs"], consumer);
  console.log("packed ESM consumer: ok");
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
