import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../analyzer/engine.js";
import { diffAnalyzerOutputs, evaluateAnalyzer, evaluateAnalyzerInput, serializeAnalyzerOutput, validateEvaluationInput, EvaluationInputError, EVALUATION_VERSION } from "../evaluation.js";
import type { AnalyzerInput } from "../analyzer/types.js";

function input(text: string, step = "Add tests"): AnalyzerInput {
  return { v: "ip@1-analysis", messages: [{ id: "u1", source: "user", text }], steps: [{ id: "s1", text: step }] };
}

describe("evaluation: metrics and snapshots", () => {
  test("computes precision and recall with explicit denominators", () => {
    const report = evaluateAnalyzer([
      { id: "one", input: input("Add tests"), expected: { clauses: [{ action: "add" }] } },
      { id: "two", input: input("Fix bug"), expected: { clauses: [{ action: "add" }] } },
    ]);
    assert.equal(report.cases, 2);
    assert.equal(report.clauses.expected, 2);
    assert.ok(report.clauses.predicted >= 2);
    assert.equal(report.clauses.truePositives, 1);
    assert.equal(report.clauses.recall, 0.5);
    assert.ok(report.failures.some((failure) => failure.caseId === "two"));
  });

  test("empty evaluation has defined neutral metrics", () => {
    const report = evaluateAnalyzer([]);
    assert.equal(report.clauses.precision, 1);
    assert.equal(report.clauses.recall, 1);
    assert.equal(report.clauses.f1, 1);
  });

  test("zero predictions do not produce perfect precision", () => {
    const report = evaluateAnalyzer([
      { id: "missing", input: input("hello", "No matching step"), expected: { clauses: [{ action: "add" }] } },
    ]);
    assert.equal(report.clauses.precision, 0);
    assert.equal(report.clauses.recall, 0);
    assert.equal(report.clauses.f1, 0);
  });

  test("snapshot diff identifies changed clauses and deterministic serialization", () => {
    const before = analyze(input("Add tests"));
    const after = analyze(input("Add tests", "Fix bug"));
    assert.equal(serializeAnalyzerOutput(before), serializeAnalyzerOutput(analyze(input("Add tests"))));
    const diff = diffAnalyzerOutputs(before, after);
    assert.equal(diff.equal, false);
    assert.ok(diff.addedLinks.length > 0 || diff.removedLinks.length > 0 || diff.addedGaps.length > 0 || diff.removedGaps.length > 0);
    assert.deepEqual(diffAnalyzerOutputs(before, before), {
      equal: true,
      versionChanged: false,
      addedClauseIds: [],
      removedClauseIds: [],
      changedClauseIds: [],
      addedLinks: [],
      removedLinks: [],
      addedGaps: [],
      removedGaps: [],
      addedQuestions: [],
      removedQuestions: [],
      addedRisks: [],
      removedRisks: [],
    });
  });

  test("safety and per-language metrics use explicit denominators", () => {
    const value = {
      v: EVALUATION_VERSION,
      cases: [
        {
          id: "en-case",
          lang: "en" as const,
          input: input("Do not install"),
          expected: { clauses: [{ action: "install", mode: "forbid" as const }], risks: ["lost_prohibition" as const] },
        },
        {
          id: "ro-case",
          lang: "ro" as const,
          input: input("Nu modifica src/a.py"),
          expected: { clauses: [{ action: "modify", mode: "forbid" as const }], risks: ["lost_prohibition" as const] },
        },
      ],
    };
    const report = evaluateAnalyzerInput(value);
    assert.equal(report.safety.expected, 2);
    assert.equal(report.safety.truePositives, 2);
    assert.equal(report.safety.recall, 1);
    assert.equal(report.byLanguage.en.expected, 1);
    assert.equal(report.byLanguage.ro.expected, 1);
    assert.equal(report.byLanguage.en.recall, 1);
    assert.equal(report.byLanguage.ro.recall, 1);
  });

  test("evaluation input validates labels and replays through the public API", () => {
    const value = {
      v: EVALUATION_VERSION,
      cases: [{ id: "case1", input: input("Add tests"), expected: { clauses: [{ action: "add" }] } }],
    };
    assert.equal(validateEvaluationInput(value), null);
    assert.equal(evaluateAnalyzerInput(value).clauses.recall, 1);
    assert.throws(() => evaluateAnalyzerInput({ ...value, cases: [{ ...value.cases[0], expected: { clauses: [{}] } }] }), EvaluationInputError);
  });
});
