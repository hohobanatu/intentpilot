import { analyze, validateAnalyzerInput } from "./analyzer/engine.js";
import type {
  AnalyzerInput,
  AnalyzerOutput,
  Clause,
  ClauseMode,
  ClauseRole,
  ClauseState,
  RiskCategory,
} from "./analyzer/types.js";

export const EVALUATION_VERSION = "ip@1-evaluation" as const;
export const MAX_EVALUATION_CASES = 10_000;

export class EvaluationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvaluationInputError";
  }
}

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
  lang?: "en" | "ro" | "mixed";
  expected: {
    clauses: ExpectedClause[];
    risks?: RiskCategory[];
  };
}

export interface EvaluationInput {
  v: typeof EVALUATION_VERSION;
  cases: EvaluationCase[];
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
  safety: Metric;
  byLanguage: Record<"en" | "ro" | "mixed", Metric>;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function validExpectedClause(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const allowed = new Set(["messageId", "action", "target", "mode", "role", "state"]);
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => !allowed.has(key))) return false;
  for (const [key, field] of Object.entries(value)) {
    if (key === "mode" && !["must", "forbid", "optional", "conditional", "uncertain"].includes(String(field))) return false;
    if (key === "role" && !["input", "output", "protected", "operation", "report", "unknown"].includes(String(field))) return false;
    if (key === "state" && !["active", "superseded", "withdrawn", "uncertain"].includes(String(field))) return false;
    if (["messageId", "action", "target"].includes(key) && typeof field !== "string") return false;
  }
  return true;
}

const RISK_CATEGORIES = new Set([
  "lost_prohibition", "invented_obligation", "false_coverage", "authority_upgrade", "wrong_supersession", "wrong_sequence", "unresolved_ambiguity",
]);

export function validateEvaluationInput(input: unknown): string | null {
  if (!isRecord(input)) return "input must be an object";
  if (!hasExactKeys(input, ["v", "cases"])) return "input must have exactly keys: v, cases";
  if (input.v !== EVALUATION_VERSION) return `v must be "${EVALUATION_VERSION}"`;
  if (!Array.isArray(input.cases)) return "cases must be an array";
  if (input.cases.length > MAX_EVALUATION_CASES) return "too many evaluation cases";
  const ids = new Set<string>();
  for (const testCase of input.cases) {
    if (!isRecord(testCase)) return "evaluation case must be an object";
    const caseKeys = Object.keys(testCase);
    if (["id", "input", "expected"].some((key) => !(key in testCase)) || caseKeys.some((key) => !["id", "input", "expected", "lang"].includes(key))) return "invalid evaluation case keys";
    if (testCase.lang !== undefined && !["en", "ro", "mixed"].includes(String(testCase.lang))) return "invalid evaluation case language";
    if (typeof testCase.id !== "string" || !/^[a-z][a-z0-9_-]{0,63}$/.test(testCase.id)) return "invalid evaluation case id";
    if (ids.has(testCase.id)) return `duplicate evaluation case id: ${testCase.id}`;
    ids.add(testCase.id);
    const analyzerError = validateAnalyzerInput(testCase.input);
    if (analyzerError !== null) return `invalid analyzer input in case ${testCase.id}: ${analyzerError}`;
    if (!isRecord(testCase.expected)) return "expected must be an object";
    const expectedKeys = Object.keys(testCase.expected);
    if (!("clauses" in testCase.expected) || expectedKeys.some((key) => !["clauses", "risks"].includes(key))) return "invalid expected keys";
    if (!Array.isArray(testCase.expected.clauses)) return "expected clauses must be an array";
    if (testCase.expected.clauses.length > MAX_EVALUATION_CASES) return "too many expected clauses";
    if (!testCase.expected.clauses.every(validExpectedClause)) return "invalid expected clause label";
    if (testCase.expected.risks !== undefined) {
      if (!Array.isArray(testCase.expected.risks) || testCase.expected.risks.length > MAX_EVALUATION_CASES) return "invalid expected risks";
      if (!testCase.expected.risks.every((risk) => typeof risk === "string" && RISK_CATEGORIES.has(risk))) return "invalid expected risk category";
    }
  }
  return null;
}

export function evaluateAnalyzerInput(input: unknown): EvaluationReport {
  const error = validateEvaluationInput(input);
  if (error !== null) throw new EvaluationInputError(error);
  return evaluateAnalyzer((input as EvaluationInput).cases);
}

export function evaluateAnalyzer(cases: EvaluationCase[]): EvaluationReport {
  let expectedCount = 0;
  let predictedCount = 0;
  let truePositives = 0;
  let safetyExpected = 0;
  let safetyPredicted = 0;
  let safetyTruePositives = 0;
  const languageCounts = {
    en: { expected: 0, predicted: 0, truePositives: 0 },
    ro: { expected: 0, predicted: 0, truePositives: 0 },
    mixed: { expected: 0, predicted: 0, truePositives: 0 },
  };
  const failures: EvaluationFailure[] = [];

  for (const testCase of cases) {
    const output = analyze(testCase.input);
    const language = testCase.lang ?? "mixed";
    const languageCount = languageCounts[language];
    const unmatched = new Set(output.clauses.map((clause) => clause.id));
    const missing: ExpectedClause[] = [];
    expectedCount += testCase.expected.clauses.length;
    predictedCount += output.clauses.length;
    languageCount.expected += testCase.expected.clauses.length;
    languageCount.predicted += output.clauses.length;

    for (const expected of testCase.expected.clauses) {
      const match = output.clauses.find((clause) => unmatched.has(clause.id) && matches(expected, clause));
      if (match) {
        unmatched.delete(match.id);
        truePositives++;
        languageCount.truePositives++;
      } else {
        missing.push(expected);
      }
    }

    if (testCase.expected.risks !== undefined) {
      const unmatchedRisks = new Set(output.risks.map((_, index) => index));
      safetyExpected += testCase.expected.risks.length;
      safetyPredicted += output.risks.length;
      for (const category of testCase.expected.risks) {
        const match = output.risks.findIndex((risk, index) => unmatchedRisks.has(index) && risk.category === category);
        if (match !== -1) {
          unmatchedRisks.delete(match);
          safetyTruePositives++;
        }
      }
    }

    if (missing.length > 0 || unmatched.size > 0) {
      failures.push({
        caseId: testCase.id,
        missing,
        unexpectedClauseIds: [...unmatched].sort(),
      });
    }
  }

  return {
    cases: cases.length,
    clauses: metric(expectedCount, predictedCount, truePositives),
    safety: metric(safetyExpected, safetyPredicted, safetyTruePositives),
    byLanguage: {
      en: metric(languageCounts.en.expected, languageCounts.en.predicted, languageCounts.en.truePositives),
      ro: metric(languageCounts.ro.expected, languageCounts.ro.predicted, languageCounts.ro.truePositives),
      mixed: metric(languageCounts.mixed.expected, languageCounts.mixed.predicted, languageCounts.mixed.truePositives),
    },
    failures,
  };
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
