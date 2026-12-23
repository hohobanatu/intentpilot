import { analyze } from "./analyzer/engine.js";
import type {
  AnalyzerInput,
  AnalyzerOutput,
  Clause,
  ClauseMode,
  ClauseRole,
  ClauseState,
} from "./analyzer/types.js";

export interface ExpectedClause {
  messageId?: string;
  action?: string;
  target?: string;
  mode?: ClauseMode;
  role?: ClauseRole;
  state?: ClauseState;
}

export interface EvaluationCase {
  id: string;
  input: AnalyzerInput;
  expected: {
    clauses: ExpectedClause[];
  };
}

export interface Metric {
  expected: number;
  predicted: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface EvaluationFailure {
  caseId: string;
  missing: ExpectedClause[];
  unexpectedClauseIds: string[];
}

export interface EvaluationReport {
  cases: number;
  clauses: Metric;
  failures: EvaluationFailure[];
}

function matches(expected: ExpectedClause, actual: Clause): boolean {
  return (
    (expected.messageId === undefined || expected.messageId === actual.messageId) &&
    (expected.action === undefined || expected.action === actual.action) &&
    (expected.target === undefined || expected.target === actual.target) &&
    (expected.mode === undefined || expected.mode === actual.mode) &&
    (expected.role === undefined || expected.role === actual.role) &&
    (expected.state === undefined || expected.state === actual.state)
  );
}

function metric(expected: number, predicted: number, truePositives: number): Metric {
  const falsePositives = predicted - truePositives;
  const falseNegatives = expected - truePositives;
  const precision = predicted === 0 ? (expected === 0 ? 1 : 0) : truePositives / predicted;
  const recall = expected === 0 ? 1 : truePositives / expected;
  const f1 = expected === 0 && predicted === 0 ? 1 : precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    expected,
    predicted,
    truePositives,
    falsePositives,
    falseNegatives,
    precision,
    recall,
    f1,
  };
}

export function evaluateAnalyzer(cases: EvaluationCase[]): EvaluationReport {
  let expectedCount = 0;
  let predictedCount = 0;
  let truePositives = 0;
  const failures: EvaluationFailure[] = [];

  for (const testCase of cases) {
    const output = analyze(testCase.input);
    const unmatched = new Set(output.clauses.map((clause) => clause.id));
    const missing: ExpectedClause[] = [];
    for (const expected of testCase.expected.clauses) {
      expectedCount++;
      const match = output.clauses.find((clause) => unmatched.has(clause.id) && matches(expected, clause));
      if (match) {
        unmatched.delete(match.id);
        truePositives++;
      } else {
        missing.push(expected);
      }
    }
    predictedCount += output.clauses.length;
    if (missing.length > 0 || unmatched.size > 0) {
      failures.push({
        caseId: testCase.id,
        missing,
        unexpectedClauseIds: [...unmatched].sort(),
      });
    }
  }

  return { cases: cases.length, clauses: metric(expectedCount, predictedCount, truePositives), failures };
}

export interface AnalyzerDiff {
  equal: boolean;
  versionChanged: boolean;
  addedClauseIds: string[];
  removedClauseIds: string[];
  changedClauseIds: string[];
  addedLinks: string[];
  removedLinks: string[];
  addedGaps: string[];
  removedGaps: string[];
  addedQuestions: string[];
  removedQuestions: string[];
  addedRisks: string[];
  removedRisks: string[];
}

function clauseKey(clause: Clause): string {
  return JSON.stringify(clause);
}

function linkKey(link: AnalyzerOutput["links"][number]): string {
  return `${link.clauseId}:${link.stepId}:${link.relation}`;
}

function gapKey(gap: AnalyzerOutput["gaps"][number]): string {
  return `${gap.clauseId}:${gap.kind}`;
}

function riskKey(risk: AnalyzerOutput["risks"][number]): string {
  return `${risk.category}:${risk.clauseIds.join(",")}:${risk.stepIds.join(",")}:${risk.severity}`;
}

function difference<T>(before: T[], after: T[], key: (value: T) => string): { added: string[]; removed: string[] } {
  const beforeKeys = new Map(before.map((value) => [key(value), value] as const));
  const afterKeys = new Map(after.map((value) => [key(value), value] as const));
  return {
    added: [...afterKeys.keys()].filter((key) => !beforeKeys.has(key)).sort(),
    removed: [...beforeKeys.keys()].filter((key) => !afterKeys.has(key)).sort(),
  };
}

export function diffAnalyzerOutputs(before: AnalyzerOutput, after: AnalyzerOutput): AnalyzerDiff {
  const beforeClauses = new Map(before.clauses.map((clause) => [clause.id, clause] as const));
  const afterClauses = new Map(after.clauses.map((clause) => [clause.id, clause] as const));
  const addedClauseIds = [...afterClauses.keys()].filter((id) => !beforeClauses.has(id)).sort();
  const removedClauseIds = [...beforeClauses.keys()].filter((id) => !afterClauses.has(id)).sort();
  const changedClauseIds = [...afterClauses.keys()]
    .filter((id) => beforeClauses.has(id) && clauseKey(beforeClauses.get(id)!) !== clauseKey(afterClauses.get(id)!))
    .sort();
  const links = difference(before.links, after.links, linkKey);
  const gaps = difference(before.gaps, after.gaps, gapKey);
  const questions = difference(before.questions, after.questions, (question) => question.id);
  const risks = difference(before.risks, after.risks, riskKey);
  const versionChanged = before.v !== after.v;
  const equal =
    !versionChanged &&
    addedClauseIds.length === 0 &&
    removedClauseIds.length === 0 &&
    changedClauseIds.length === 0 &&
    links.added.length === 0 &&
    links.removed.length === 0 &&
    gaps.added.length === 0 &&
    gaps.removed.length === 0 &&
    questions.added.length === 0 &&
    questions.removed.length === 0 &&
    risks.added.length === 0 &&
    risks.removed.length === 0;
  return {
    equal,
    versionChanged,
    addedClauseIds,
    removedClauseIds,
    changedClauseIds,
    addedLinks: links.added,
    removedLinks: links.removed,
    addedGaps: gaps.added,
    removedGaps: gaps.removed,
    addedQuestions: questions.added,
    removedQuestions: questions.removed,
    addedRisks: risks.added,
    removedRisks: risks.removed,
  };
}

export function serializeAnalyzerOutput(output: AnalyzerOutput): string {
  return JSON.stringify(output);
}
