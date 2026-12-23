/**
 * IntentPilot core types — ip@1 frozen contract.
 * These types define the exact JSON schema for the core state machine.
 */

export const CORE_VERSION = "ip@1" as const;
export type CoreVersion = typeof CORE_VERSION;

export const MAX_EVENTS = 100_000;
export const MAX_ID_LENGTH = 64;
export const MAX_TARGET_LENGTH = 512;
export const MAX_NOTE_LENGTH = 4096;

export const ID_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;

export type Mode = "must" | "forbid" | "optional";
export type ProofResult = "pass" | "fail" | "unknown";

export interface AddEvent {
  kind: "add";
  id: string;
  mode: Mode;
  action: string;
  target: string;
}

export interface ReviseEvent {
  kind: "revise";
  id: string;
  mode: Mode;
  action: string;
  target: string;
}

export interface WithdrawEvent {
  kind: "withdraw";
  id: string;
}

export interface MapEvent {
  kind: "map";
  id: string;
  step: string;
}

export interface ProofEvent {
  kind: "proof";
  id: string;
  rev: number;
  result: ProofResult;
}

export interface NoteEvent {
  kind: "note";
  text: string;
}

export type CoreEvent = AddEvent | ReviseEvent | WithdrawEvent | MapEvent | ProofEvent | NoteEvent;

export interface CoreInput {
  v: CoreVersion;
  events: CoreEvent[];
}

export type RowStatus =
  | "conflict"
  | "failed"
  | "optional"
  | "unmapped"
  | "proven"
  | "pending";

export interface CoreRow {
  id: string;
  rev: number;
  status: RowStatus;
}

export type Outcome = "complete" | "incomplete" | "failed" | "conflict" | "empty";

export interface CoreOutput {
  v: CoreVersion;
  outcome: Outcome;
  rows: CoreRow[];
  ignored: number;
}

export interface CoreError {
  error: "INVALID_INPUT" | "IO_OR_INTERNAL";
}

/** Internal state for a single tracked id */
export interface IdState {
  id: string;
  mode: Mode;
  action: string;
  target: string;
  rev: number;
  active: boolean;
  addOrder: number;
  maps: Set<string>;
  proofs: Map<number, ProofResult>; // rev -> latest result
}
