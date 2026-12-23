import {
  CORE_VERSION,
  MAX_EVENTS,
  MAX_NOTE_LENGTH,
  MAX_TARGET_LENGTH,
  ID_PATTERN,
  type CoreEvent,
  type CoreInput,
  type Mode,
  type ProofResult,
} from "./types.js";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(obj: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(obj).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length) return false;
  return actual.every((k, i) => k === expected[i]);
}

function isValidId(id: unknown): id is string {
  return typeof id === "string" && ID_PATTERN.test(id);
}

function isValidStep(step: unknown): step is string {
  return typeof step === "string" && ID_PATTERN.test(step);
}

function isValidAction(action: unknown): action is string {
  return typeof action === "string" && ID_PATTERN.test(action);
}

function isValidTarget(target: unknown): target is string {
  return typeof target === "string" && target.length >= 1 && target.length <= MAX_TARGET_LENGTH;
}

function isValidNoteText(text: unknown): text is string {
  return typeof text === "string" && text.length <= MAX_NOTE_LENGTH;
}

function isValidMode(mode: unknown): mode is Mode {
  return mode === "must" || mode === "forbid" || mode === "optional";
}

function isValidProofResult(result: unknown): result is ProofResult {
  return result === "pass" || result === "fail" || result === "unknown";
}

function isValidRev(rev: unknown): rev is number {
  return typeof rev === "number" && Number.isSafeInteger(rev) && rev > 0;
}

function validateEvent(event: unknown): event is CoreEvent {
  if (!isObject(event)) return false;
  const kind = event.kind;

  switch (kind) {
    case "add":
      return (
        hasExactKeys(event, ["kind", "id", "mode", "action", "target"]) &&
        isValidId(event.id) &&
        isValidMode(event.mode) &&
        isValidAction(event.action) &&
        isValidTarget(event.target)
      );
    case "revise":
      return (
        hasExactKeys(event, ["kind", "id", "mode", "action", "target"]) &&
        isValidId(event.id) &&
        isValidMode(event.mode) &&
        isValidAction(event.action) &&
        isValidTarget(event.target)
      );
    case "withdraw":
      return hasExactKeys(event, ["kind", "id"]) && isValidId(event.id);
    case "map":
      return (
        hasExactKeys(event, ["kind", "id", "step"]) &&
        isValidId(event.id) &&
        isValidStep(event.step)
      );
    case "proof":
      return (
        hasExactKeys(event, ["kind", "id", "rev", "result"]) &&
        isValidId(event.id) &&
        isValidRev(event.rev) &&
        isValidProofResult(event.result)
      );
    case "note":
      return hasExactKeys(event, ["kind", "text"]) && isValidNoteText(event.text);
    default:
      return false;
  }
}

/** Validates the top-level input shape. Returns null if valid, error message if invalid. */
export function validateInputShape(input: unknown): string | null {
  if (!isObject(input)) return "input must be an object";
  if (!hasExactKeys(input, ["v", "events"])) return "input must have exactly keys: v, events";
  if (input.v !== CORE_VERSION) return `v must be "${CORE_VERSION}"`;
  if (!Array.isArray(input.events)) return "events must be an array";
  if (input.events.length > MAX_EVENTS) return `events exceeds maximum of ${MAX_EVENTS}`;
  for (let i = 0; i < input.events.length; i++) {
    if (!validateEvent(input.events[i])) {
      return `event at index ${i} is invalid`;
    }
  }
  return null;
}
