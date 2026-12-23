import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const cli = resolve("dist/cli.js");

function run(args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

describe("cli: hardened input and errors", () => {
  test("valid core input preserves the compact output contract", () => {
    const directory = mkdtempSync(join(tmpdir(), "intentpilot-cli-"));
    try {
      const file = join(directory, "input.json");
      writeFileSync(file, JSON.stringify({ v: "ip@1", events: [] }));
      const result = run(["check", "--input", file]);
      assert.equal(result.status, 0);
      assert.equal(result.stdout, '{"v":"ip@1","outcome":"empty","rows":[],"ignored":0}\n');
      assert.equal(result.stderr, "");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("invalid JSON exits 3 without a stack or path", () => {
    const directory = mkdtempSync(join(tmpdir(), "intentpilot-cli-"));
    try {
      const file = join(directory, "input.json");
      writeFileSync(file, "not json");
      const result = run(["check", "--input", file]);
      assert.equal(result.status, 3);
      assert.equal(result.stdout, '{"error":"INVALID_INPUT"}\n');
      assert.equal(result.stderr, "");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("missing files exit 2 with the I/O error", () => {
    const result = run(["check", "--input", join(tmpdir(), "intentpilot-does-not-exist.json")]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '{"error":"IO_OR_INTERNAL"}\n');
  });

  test("analyzer validation errors are not mislabeled as internal errors", () => {
    const directory = mkdtempSync(join(tmpdir(), "intentpilot-cli-"));
    try {
      const file = join(directory, "input.json");
      writeFileSync(file, JSON.stringify({ v: "ip@1-analysis", messages: [], steps: [], extra: true }));
      const result = run(["analyze", "--input", file]);
      assert.equal(result.status, 3);
      assert.equal(result.stdout, '{"error":"INVALID_INPUT"}\n');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("bounded reads reject oversized input before parsing", () => {
    const directory = mkdtempSync(join(tmpdir(), "intentpilot-cli-"));
    try {
      const file = join(directory, "input.json");
      writeFileSync(file, JSON.stringify({ v: "ip@1", events: [] }));
      const result = run(["check", "--input", file, "--max-input-bytes", "10"]);
      assert.equal(result.status, 3);
      assert.equal(result.stdout, '{"error":"INVALID_INPUT"}\n');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("evaluate command returns a versioned metrics report", () => {
    const directory = mkdtempSync(join(tmpdir(), "intentpilot-cli-"));
    try {
      const file = join(directory, "evaluation.json");
      writeFileSync(file, JSON.stringify({
        v: "ip@1-evaluation",
        cases: [{
          id: "case1",
          input: { v: "ip@1-analysis", messages: [{ id: "u1", source: "user", text: "Add tests" }], steps: [] },
          expected: { clauses: [{ action: "add" }] },
        }],
      }));
      const result = run(["evaluate", "--input", file]);
      assert.equal(result.status, 0);
      const output = JSON.parse(result.stdout);
      assert.equal(output.v, "ip@1-evaluation");
      assert.equal(output.clauses.recall, 1);
      assert.ok(output.safety);
      assert.ok(output.byLanguage.en);
      assert.ok(output.byLanguage.ro);
      assert.ok(output.byLanguage.mixed);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("unknown arguments fail closed with usage on stderr", () => {
    const result = run(["check", "--input", "file", "--unknown"]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Usage:/);
  });
});
