/**
 * IntentPilot analyzer types — ip@1-analysis contract.
 * Offline bilingual (EN/RO) natural language clause extractor.
 */

export const ANALYZER_VERSION = "ip@1-analysis" as const;
export type AnalyzerVersion = typeof ANALYZER_VERSION;

export const MAX_ANALYZER_MESSAGES = 100_000;
export const MAX_ANALYZER_STEPS = 100_000;
export const MAX_ANALYZER_MESSAGE_TEXT_LENGTH = 1_000_000;
export const MAX_ANALYZER_STEP_TEXT_LENGTH = 100_000;

export type MessageSource = "user" | "assistant" | "attachment" | "tool";

export interface AnalyzerMessage {
  id: string;
  source: MessageSource;
  text: string;
}

export interface AnalyzerStep {
  id: string;
  text: string;
}

export interface AnalyzerInput {
  v: AnalyzerVersion;
  messages: AnalyzerMessage[];
  steps: AnalyzerStep[];
}

export type ClauseMode = "must" | "forbid" | "optional" | "conditional" | "uncertain";
export type ClauseRole = "input" | "output" | "protected" | "operation" | "report" | "unknown";
export type ClauseState = "active" | "superseded" | "withdrawn" | "uncertain";

export interface Clause {
  id: string;
  messageId: string;
  start: number;
  end: number;
  mode: ClauseMode;
  action: string;
  target: string;
  role: ClauseRole;
  state: ClauseState;
  /** Additional deterministic metadata */
  lang: "en" | "ro" | "mixed";
  negationScope: string[];
  confidence: "high" | "medium" | "low";
  notes: string[];
}

export type LinkRelation = "covers" | "partial" | "contradicts" | "uncertain";

export interface ClauseLink {
  clauseId: string;
  stepId: string;
  relation: LinkRelation;
  reason: string;
}

export interface Gap {
  clauseId: string;
  kind: "missing" | "partial";
  description: string;
}

export interface Question {
  id: string;
  clauseIds: string[];
  text: string;
  priority: "low" | "medium" | "high";
}

export type RiskCategory =
  | "lost_prohibition"
  | "invented_obligation"
  | "false_coverage"
  | "authority_upgrade"
  | "wrong_supersession"
  | "wrong_sequence"
  | "unresolved_ambiguity";

export interface Risk {
  category: RiskCategory;
  clauseIds: string[];
  stepIds: string[];
  severity: "info" | "warning" | "error";
  description: string;
}

export interface AnalyzerOutput {
  v: AnalyzerVersion;
  clauses: Clause[];
  links: ClauseLink[];
  gaps: Gap[];
  questions: Question[];
  risks: Risk[];
}
