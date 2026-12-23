/**
 * IntentPilot — deterministic bilingual request coverage and change analyzer.
 *
 * Track A (core): Frozen ip@1 state machine for event-sourced request tracking.
 * Track B (analyzer): Offline bilingual (EN/RO) natural language clause extractor.
 */

export { check, InvalidInputError } from "./core/engine.js";
export {
  CORE_VERSION,
  MAX_EVENTS,
  MAX_ID_LENGTH,
  MAX_TARGET_LENGTH,
  MAX_NOTE_LENGTH,
  ID_PATTERN,
  type CoreEvent,
  type CoreInput,
  type CoreOutput,
  type CoreRow,
  type CoreError,
  type AddEvent,
  type ReviseEvent,
  type WithdrawEvent,
  type MapEvent,
  type ProofEvent,
  type NoteEvent,
  type Mode,
  type ProofResult,
  type RowStatus,
  type Outcome,
} from "./core/types.js";

export { analyze, AnalyzerInputError, redactSensitive, validateAnalyzerInput } from "./analyzer/engine.js";
export {
  evaluateAnalyzer,
  evaluateAnalyzerInput,
  validateEvaluationInput,
  EvaluationInputError,
  EVALUATION_VERSION,
  MAX_EVALUATION_CASES,
  diffAnalyzerOutputs,
  serializeAnalyzerOutput,
  type EvaluationCase,
  type EvaluationInput,
  type ExpectedClause,
  type EvaluationReport,
  type EvaluationFailure,
  type Metric,
  type AnalyzerDiff,
} from "./evaluation.js";
export {
  ANALYZER_VERSION,
  MAX_ANALYZER_MESSAGES,
  MAX_ANALYZER_STEPS,
  MAX_ANALYZER_MESSAGE_TEXT_LENGTH,
  MAX_ANALYZER_STEP_TEXT_LENGTH,
  type AnalyzerInput,
  type AnalyzerOutput,
  type AnalyzerMessage,
  type AnalyzerStep,
  type Clause,
  type ClauseMode,
  type ClauseRole,
  type ClauseState,
  type ClauseLink,
  type LinkRelation,
  type Gap,
  type Question,
  type Risk,
  type MessageSource,
} from "./analyzer/types.js";
