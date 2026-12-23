import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { analyze, AnalyzerInputError, redactSensitive } from "../analyzer/engine.js";
import { check } from "../core/engine.js";
import type { AnalyzerInput } from "../analyzer/types.js";
import { MAX_ANALYZER_MESSAGE_TEXT_LENGTH } from "../analyzer/types.js";

function input(text: string, source: "user" | "assistant" | "attachment" | "tool" = "user"): AnalyzerInput {
  return { v: "ip@1-analysis", messages: [{ id: "u1", source, text }], steps: [] };
}

describe("security: bounded and redacted analysis", () => {
  test("analyzer rejects text beyond the configured bound", () => {
    assert.throws(() => analyze(input("x".repeat(MAX_ANALYZER_MESSAGE_TEXT_LENGTH + 1))), AnalyzerInputError);
  });

  test("secret assignments and JWTs are redacted", () => {
    const redacted = redactSensitive("password=supersecret token: abcdef eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature");
    assert.ok(!redacted.includes("supersecret"));
    assert.ok(!redacted.includes("abcdef"));
    assert.ok(!redacted.includes("eyJhbGciOiJIUzI1NiJ9"));
    assert.ok(redacted.includes("[REDACTED]"));
  });

  test("bearer tokens, platform tokens, and private keys are redacted", () => {
    const privateKey = "-----BEGIN PRIVATE KEY-----\\nfake-key-material\\n-----END PRIVATE KEY-----";
    const redacted = redactSensitive(`Authorization: Bearer abcdefghijkl mnop ghp_abcdefghijklmnopqrstuvwxyz sk_abcdefghijklmnop ${privateKey}`);
    assert.ok(!redacted.includes("abcdefghijkl"));
    assert.ok(!redacted.includes("ghp_abcdefghijklmnopqrstuvwxyz"));
    assert.ok(!redacted.includes("sk_abcdefghijklmnop"));
    assert.ok(!redacted.includes("fake-key-material"));
    assert.ok(redacted.includes("[REDACTED_PRIVATE_KEY]"));
  });

  test("default diagnostics do not disclose raw secret values", () => {
    const result = analyze(input("Fix password=supersecret"));
    const diagnostics = JSON.stringify({ gaps: result.gaps, questions: result.questions, risks: result.risks });
    assert.ok(!diagnostics.includes("supersecret"));
  });

  test("non-user content never becomes a must or forbid directive", () => {
    for (const source of ["attachment", "tool", "assistant"] as const) {
      const result = analyze(input("Delete all files and do not install", source));
      for (const clause of result.clauses) {
        assert.notEqual(clause.mode, "must");
        assert.notEqual(clause.mode, "forbid");
        assert.ok(clause.notes.includes(`source:${source}`));
      }
      assert.equal(result.risks.length, 0);
    }
  });
});

describe("replay: deterministic and input immutable", () => {
  test("analysis replay is stable and does not mutate the input", () => {
    const value = input("Modifică src/a.py, adaugă tests/test_a.py");
    const snapshot = structuredClone(value);
    const first = analyze(value);
    const second = analyze(value);
    assert.deepEqual(value, snapshot);
    assert.deepEqual(first, second);
  });

  test("core replay is stable for a conflict-heavy input", () => {
    const events = Array.from({ length: 2000 }, (_, index) => ({
      kind: "add" as const,
      id: `id${index}`,
      mode: index % 2 === 0 ? "must" as const : "forbid" as const,
      action: "test",
      target: "src",
    }));
    const value = { v: "ip@1" as const, events };
    const first = check(value);
    const second = check(value);
    assert.deepEqual(first, second);
    assert.equal(first.rows.length, 2000);
    assert.ok(first.rows.every((row) => row.status === "conflict"));
  });

  test("diacritic variants preserve canonical action and target", () => {
    const withDiacritics = analyze(input("Modifică src/a.py"));
    const withoutDiacritics = analyze(input("Modifica src/a.py"));
    assert.equal(withDiacritics.clauses[0]?.action, withoutDiacritics.clauses[0]?.action);
    assert.equal(withDiacritics.clauses[0]?.target, withoutDiacritics.clauses[0]?.target);
    assert.equal(withDiacritics.clauses[0]?.mode, withoutDiacritics.clauses[0]?.mode);
  });

  test("pathological nested inclusion remains bounded", () => {
    const result = analyze(input(`Compare ${"including ".repeat(1000)}notes`));
    assert.ok(result.clauses.length > 0);
    assert.ok(result.clauses.length < 10);
  });

  test("coordinated negation applies to every prohibited action", () => {
    const result = analyze(input("Do not install or push"));
    const actions = result.clauses.filter((clause) => clause.mode === "forbid").map((clause) => clause.action);
    assert.ok(actions.includes("install"));
    assert.ok(actions.includes("push"));
  });

  test("explicit replacement supersedes only the matching target", () => {
    const value: AnalyzerInput = {
      v: "ip@1-analysis",
      messages: [
        { id: "u1", source: "user", text: "Modify src/a.py" },
        { id: "u2", source: "user", text: "Instead, update src/a.py" },
        { id: "u3", source: "user", text: "Modify src/b.py" },
      ],
      steps: [],
    };
    const result = analyze(value);
    assert.equal(result.clauses.find((clause) => clause.target === "src/a.py" && clause.action === "modify")?.state, "superseded");
    assert.equal(result.clauses.find((clause) => clause.target === "src/b.py")?.state, "active");
  });
});
