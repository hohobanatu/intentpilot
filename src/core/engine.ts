import type {
  CoreEvent,
  CoreInput,
  CoreOutput,
  CoreRow,
  IdState,
  Outcome,
  RowStatus,
} from "./types.js";
import { validateInputShape } from "./validate.js";

class InvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInputError";
  }
}

/**
 * Executes the ip@1 core state machine.
 * Pure function: no I/O, no clock, no randomness, no global mutable state.
 * @param input - Parsed JSON value matching the ip@1 schema
 * @returns CoreOutput on success, or throws InvalidInputError for invalid input
 */
export function check(input: unknown): CoreOutput {
  const shapeError = validateInputShape(input);
  if (shapeError !== null) {
    throw new InvalidInputError(shapeError);
  }
  const coreInput = input as CoreInput;

  const states = new Map<string, IdState>();
  const addOrder: string[] = [];
  let ignored = 0;

  for (const event of coreInput.events) {
    applyEvent(event, states, addOrder, (n) => (ignored += n));
  }

  const conflictIndex = buildConflictIndex(states);
  const rows = computeRows(states, addOrder, conflictIndex);
  const outcome = computeOutcome(rows, states);

  return {
    v: "ip@1",
    outcome,
    rows,
    ignored,
  };
}

function applyEvent(
  event: CoreEvent,
  states: Map<string, IdState>,
  addOrder: string[],
  addIgnored: (n: number) => void,
): void {
  switch (event.kind) {
    case "add": {
      if (states.has(event.id)) {
        throw new InvalidInputError(`id "${event.id}" already exists (ids are never reusable)`);
      }
      states.set(event.id, {
        id: event.id,
        mode: event.mode,
        action: event.action,
        target: event.target,
        rev: 1,
        active: true,
        addOrder: addOrder.length,
        maps: new Set(),
        proofs: new Map(),
      });
      addOrder.push(event.id);
      break;
    }
    case "revise": {
      const state = states.get(event.id);
      if (!state || !state.active) {
        throw new InvalidInputError(`cannot revise inactive or unknown id "${event.id}"`);
      }
      state.mode = event.mode;
      state.action = event.action;
      state.target = event.target;
      state.rev += 1;
      state.maps.clear();
      state.proofs.clear();
      break;
    }
    case "withdraw": {
      const state = states.get(event.id);
      if (!state || !state.active) {
        throw new InvalidInputError(`cannot withdraw inactive or unknown id "${event.id}"`);
      }
      state.active = false;
      break;
    }
    case "map": {
      const state = states.get(event.id);
      if (!state || !state.active) {
        throw new InvalidInputError(`cannot map inactive or unknown id "${event.id}"`);
      }
      state.maps.add(event.step);
      break;
    }
    case "proof": {
      const state = states.get(event.id);
      if (!state || !state.active) {
        throw new InvalidInputError(`cannot prove inactive or unknown id "${event.id}"`);
      }
      if (event.rev > state.rev) {
        throw new InvalidInputError(
          `proof rev ${event.rev} exceeds current rev ${state.rev} for id "${event.id}"`,
        );
      }
      if (event.rev < state.rev) {
        addIgnored(1);
        return;
      }
      state.proofs.set(event.rev, event.result);
      break;
    }
    case "note": {
      // Notes never change state
      break;
    }
  }
}

function latestProof(state: IdState): "pass" | "fail" | "unknown" | null {
  const result = state.proofs.get(state.rev);
  return result ?? null;
}

interface ConflictIndexEntry {
  must: boolean;
  forbid: boolean;
}

function conflictKey(action: string, target: string): string {
  return JSON.stringify([action, target]);
}

function buildConflictIndex(states: Map<string, IdState>): Map<string, ConflictIndexEntry> {
  const index = new Map<string, ConflictIndexEntry>();
  for (const state of states.values()) {
    if (!state.active || (state.mode !== "must" && state.mode !== "forbid")) continue;
    const key = conflictKey(state.action, state.target);
    const entry = index.get(key) ?? { must: false, forbid: false };
    entry[state.mode] = true;
    index.set(key, entry);
  }
  return index;
}

function hasConflict(state: IdState, index: Map<string, ConflictIndexEntry>): boolean {
  if (state.mode !== "must" && state.mode !== "forbid") return false;
  const entry = index.get(conflictKey(state.action, state.target));
  if (!entry) return false;
  return state.mode === "must" ? entry.forbid : entry.must;
}

function computeRows(
  states: Map<string, IdState>,
  addOrder: string[],
  conflictIndex: Map<string, ConflictIndexEntry>,
): CoreRow[] {
  const rows: CoreRow[] = [];
  for (const id of addOrder) {
    const state = states.get(id)!;
    if (!state.active) continue;

    let status: RowStatus;
    if (hasConflict(state, conflictIndex)) {
      status = "conflict";
    } else {
      const proof = latestProof(state);
      if (proof === "fail") {
        status = "failed";
      } else if (state.mode === "optional") {
        status = "optional";
      } else if (state.maps.size === 0) {
        status = "unmapped";
      } else if (proof === "pass") {
        status = "proven";
      } else {
        status = "pending";
      }
    }
    rows.push({ id: state.id, rev: state.rev, status });
  }
  return rows;
}

function computeOutcome(rows: CoreRow[], states: Map<string, IdState>): Outcome {
  if (rows.some((r) => r.status === "conflict")) return "conflict";
  if (rows.some((r) => r.status === "failed")) return "failed";
  if (rows.some((r) => r.status === "unmapped" || r.status === "pending")) return "incomplete";

  const hasActiveNonOptional = rows.some((r) => {
    const state = states.get(r.id);
    return state && state.mode !== "optional";
  });
  if (!hasActiveNonOptional) return "empty";

  return "complete";
}

export { InvalidInputError };
