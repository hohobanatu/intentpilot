import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { check } from "../core/engine.js";
import type { CoreEvent } from "../core/types.js";

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe("core: generated state-machine invariants", () => {
  test("valid generated event sequences replay with stable rows and withdrawals", () => {
    const random = randomGenerator(7301);
    for (let scenario = 0; scenario < 50; scenario++) {
      const events: CoreEvent[] = [];
      const active = new Set<string>();
      const addOrder: string[] = [];
      const revisions = new Map<string, number>();
      let nextId = 0;
      for (let step = 0; step < 30; step++) {
        const ids = [...active];
        const choice = random();
        if (ids.length === 0 || choice < 0.25) {
          const id = `id${nextId++}`;
          addOrder.push(id);
          active.add(id);
          revisions.set(id, 1);
          events.push({ kind: "add", id, mode: random() < 0.5 ? "must" : "forbid", action: `action${step % 3}`, target: `target${step % 2}` });
        } else if (choice < 0.45) {
          const id = ids[Math.floor(random() * ids.length)]!;
          const revision = (revisions.get(id) ?? 1) + 1;
          revisions.set(id, revision);
          events.push({ kind: "revise", id, mode: random() < 0.5 ? "must" : "optional", action: `action${step % 3}`, target: `target${step % 2}` });
        } else if (choice < 0.65) {
          const id = ids[Math.floor(random() * ids.length)]!;
          events.push({ kind: "map", id, step: `step${step % 4}` });
        } else if (choice < 0.85) {
          const id = ids[Math.floor(random() * ids.length)]!;
          const current = revisions.get(id) ?? 1;
          const revision = random() < 0.75 ? current : Math.max(1, current - 1);
          events.push({ kind: "proof", id, rev: revision, result: random() < 0.5 ? "pass" : "fail" });
        } else if (choice < 0.95) {
          const id = ids[Math.floor(random() * ids.length)]!;
          active.delete(id);
          events.push({ kind: "withdraw", id });
        } else {
          events.push({ kind: "note", text: `note-${scenario}-${step}` });
        }
      }
      const input = { v: "ip@1" as const, events };
      const first = check(input);
      const second = check(structuredClone(input));
      assert.deepEqual(first, second);
      assert.deepEqual(first.rows.map((row) => row.id), addOrder.filter((id) => active.has(id)));
      assert.equal(new Set(first.rows.map((row) => row.id)).size, first.rows.length);
      assert.ok(first.ignored >= 0);
      if (first.rows.some((row) => row.status === "conflict")) assert.equal(first.outcome, "conflict");
      if (!first.rows.some((row) => row.status === "conflict") && first.rows.some((row) => row.status === "failed")) assert.equal(first.outcome, "failed");
    }
  });
});
