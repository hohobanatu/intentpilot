import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { check, InvalidInputError } from "../core/engine.js";
import type { CoreInput, CoreEvent } from "../core/types.js";

// ─── Helper to build events ───

function add(id: string, mode: "must" | "forbid" | "optional", action: string, target: string): CoreEvent {
  return { kind: "add", id, mode, action, target };
}
function revise(id: string, mode: "must" | "forbid" | "optional", action: string, target: string): CoreEvent {
  return { kind: "revise", id, mode, action, target };
}
function withdraw(id: string): CoreEvent {
  return { kind: "withdraw", id };
}
function map(id: string, step: string): CoreEvent {
  return { kind: "map", id, step };
}
function proof(id: string, rev: number, result: "pass" | "fail" | "unknown"): CoreEvent {
  return { kind: "proof", id, rev, result };
}
function note(text: string): CoreEvent {
  return { kind: "note", text };
}
function input(events: CoreEvent[]): CoreInput {
  return { v: "ip@1", events };
}

// ─── Basic happy paths ───

describe("core: basic flows", () => {
  test("single must with map and pass proof → complete/proven", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "proven" }]);
    assert.equal(result.ignored, 0);
  });

  test("empty events → empty outcome", () => {
    const result = check(input([]));
    assert.equal(result.outcome, "empty");
    assert.deepEqual(result.rows, []);
  });

  test("only notes → empty outcome", () => {
    const result = check(input([note("hello"), note("world")]));
    assert.equal(result.outcome, "empty");
    assert.deepEqual(result.rows, []);
  });

  test("must without map → unmapped/incomplete", () => {
    const result = check(input([add("a", "must", "test", "src")]));
    assert.equal(result.outcome, "incomplete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "unmapped" }]);
  });

  test("must with map but no proof → pending/incomplete", () => {
    const result = check(input([add("a", "must", "test", "src"), map("a", "s1")]));
    assert.equal(result.outcome, "incomplete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "pending" }]);
  });

  test("must with map and unknown proof → pending/incomplete", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "unknown"),
    ]));
    assert.equal(result.outcome, "incomplete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "pending" }]);
  });

  test("must with map and fail proof → failed", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "fail"),
    ]));
    assert.equal(result.outcome, "failed");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "failed" }]);
  });
});

// ─── Optional mode ───

describe("core: optional mode", () => {
  test("optional with map and pass → optional status", () => {
    const result = check(input([
      add("a", "optional", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
    ]));
    assert.equal(result.outcome, "empty"); // no active non-optional rows
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "optional" }]);
  });

  test("optional with fail proof → failed (failed takes priority over optional)", () => {
    const result = check(input([
      add("a", "optional", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "fail"),
    ]));
    assert.equal(result.outcome, "failed");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "failed" }]);
  });

  test("optional without map → optional (not unmapped)", () => {
    const result = check(input([add("a", "optional", "test", "src")]));
    assert.equal(result.outcome, "empty");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "optional" }]);
  });
});

// ─── Conflict detection ───

describe("core: conflicts", () => {
  test("must + forbid same action+target → conflict", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "forbid", "test", "src"),
    ]));
    assert.equal(result.outcome, "conflict");
    assert.deepEqual(result.rows, [
      { id: "a", rev: 1, status: "conflict" },
      { id: "b", rev: 1, status: "conflict" },
    ]);
  });

  test("must + forbid different target → no conflict", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "forbid", "test", "lib"),
      map("a", "s1"),
      proof("a", 1, "pass"),
      map("b", "s2"),
      proof("b", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
  });

  test("must + forbid different action → no conflict", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "forbid", "build", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
      map("b", "s2"),
      proof("b", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
  });

  test("optional never conflicts", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "optional", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [
      { id: "a", rev: 1, status: "proven" },
      { id: "b", rev: 1, status: "optional" },
    ]);
  });

  test("withdrawn id does not conflict", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "forbid", "test", "src"),
      withdraw("b"),
      map("a", "s1"),
      proof("a", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "proven" }]);
  });
});

// ─── Revise semantics ───

describe("core: revise", () => {
  test("revise increments rev and clears maps/proofs", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
      revise("a", "must", "test", "lib"),
    ]));
    assert.equal(result.outcome, "incomplete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 2, status: "unmapped" }]);
  });

  test("revise with same payload still increments rev", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),
      revise("a", "must", "test", "src"),
    ]));
    assert.deepEqual(result.rows, [{ id: "a", rev: 2, status: "unmapped" }]);
  });

  test("proof on old rev after revise is ignored", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      revise("a", "must", "test", "lib"),
      proof("a", 1, "pass"), // old rev
      map("a", "s1"),
      proof("a", 2, "pass"),
    ]));
    assert.equal(result.ignored, 1);
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 2, status: "proven" }]);
  });

  test("future rev proof is invalid", () => {
    assert.throws(
      () => check(input([
        add("a", "must", "test", "src"),
        proof("a", 5, "pass"), // rev 5 > current rev 1
      ])),
      InvalidInputError,
    );
  });
});

// ─── Withdraw semantics ───

describe("core: withdraw", () => {
  test("withdrawn rows are omitted", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "must", "build", "lib"),
      withdraw("b"),
      map("a", "s1"),
      proof("a", 1, "pass"),
    ]));
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "proven" }]);
  });

  test("cannot withdraw unknown id", () => {
    assert.throws(() => check(input([withdraw("nonexist")])), InvalidInputError);
  });

  test("cannot withdraw already withdrawn id", () => {
    assert.throws(
      () => check(input([add("a", "must", "test", "src"), withdraw("a"), withdraw("a")])),
      InvalidInputError,
    );
  });

  test("cannot map withdrawn id", () => {
    assert.throws(
      () => check(input([add("a", "must", "test", "src"), withdraw("a"), map("a", "s1")])),
      InvalidInputError,
    );
  });
});

// ─── Duplicate / replay ───

describe("core: duplicates and replay", () => {
  test("duplicate add id is invalid (never reusable)", () => {
    assert.throws(
      () => check(input([
        add("a", "must", "test", "src"),
        withdraw("a"),
        add("a", "must", "test", "lib"), // reuse after withdraw
      ])),
      InvalidInputError,
    );
  });

  test("idempotent map (same step twice)", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      map("a", "s1"), // duplicate
      proof("a", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
  });

  test("last current proof wins", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "fail"),
      proof("a", 1, "pass"), // later proof overrides
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "proven" }]);
  });

  test("proof may precede mapping", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      proof("a", 1, "pass"),
      map("a", "s1"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 1, status: "proven" }]);
  });
});

// ─── Revision A-B-A pattern ───

describe("core: revision A-B-A", () => {
  test("revise A→B→A creates rev 3", () => {
    const result = check(input([
      add("a", "must", "test", "src"),           // rev 1
      revise("a", "must", "test", "lib"),         // rev 2
      revise("a", "must", "test", "src"),         // rev 3 (back to original)
      map("a", "s1"),
      proof("a", 3, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.deepEqual(result.rows, [{ id: "a", rev: 3, status: "proven" }]);
  });
});

// ─── Validation errors ───

describe("core: validation", () => {
  test("wrong version", () => {
    assert.throws(
      () => check({ v: "ip@2", events: [] } as unknown),
      InvalidInputError,
    );
  });

  test("extra keys in input", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [], extra: true } as unknown),
      InvalidInputError,
    );
  });

  test("invalid id format (uppercase)", () => {
    assert.throws(
      () => check(input([add("A", "must", "test", "src")])),
      InvalidInputError,
    );
  });

  test("invalid id format (starts with digit)", () => {
    assert.throws(
      () => check(input([add("1a", "must", "test", "src")])),
      InvalidInputError,
    );
  });

  test("id too long (65 chars)", () => {
    const longId = "a" + "b".repeat(64);
    assert.throws(
      () => check(input([add(longId, "must", "test", "src")])),
      InvalidInputError,
    );
  });

  test("id exactly 64 chars is valid", () => {
    const id64 = "a" + "b".repeat(63);
    const result = check(input([add(id64, "must", "test", "src")]));
    assert.equal(result.rows.length, 1);
  });

  test("empty target is invalid", () => {
    assert.throws(
      () => check(input([add("a", "must", "test", "")])),
      InvalidInputError,
    );
  });

  test("target exactly 512 chars is valid", () => {
    const target512 = "x".repeat(512);
    const result = check(input([add("a", "must", "test", target512)]));
    assert.equal(result.rows.length, 1);
  });

  test("target 513 chars is invalid", () => {
    const target513 = "x".repeat(513);
    assert.throws(
      () => check(input([add("a", "must", "test", target513)])),
      InvalidInputError,
    );
  });

  test("note text 4096 chars is valid", () => {
    const result = check(input([note("x".repeat(4096))]));
    assert.equal(result.outcome, "empty");
  });

  test("note text 4097 chars is invalid", () => {
    assert.throws(
      () => check(input([note("x".repeat(4097))])),
      InvalidInputError,
    );
  });

  test("extra keys in event", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [{ kind: "add", id: "a", mode: "must", action: "test", target: "src", extra: 1 }] } as unknown),
      InvalidInputError,
    );
  });

  test("missing required field in event", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [{ kind: "add", id: "a", mode: "must" }] } as unknown),
      InvalidInputError,
    );
  });

  test("invalid mode value", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [{ kind: "add", id: "a", mode: "maybe", action: "test", target: "src" }] } as unknown),
      InvalidInputError,
    );
  });

  test("invalid proof result", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [
        { kind: "add", id: "a", mode: "must", action: "test", target: "src" },
        { kind: "proof", id: "a", rev: 1, result: "maybe" },
      ]} as unknown),
      InvalidInputError,
    );
  });

  test("non-positive rev", () => {
    assert.throws(
      () => check({ v: "ip@1", events: [
        { kind: "add", id: "a", mode: "must", action: "test", target: "src" },
        { kind: "proof", id: "a", rev: 0, result: "pass" },
      ]} as unknown),
      InvalidInputError,
    );
  });

  test("reference to unknown id", () => {
    assert.throws(() => check(input([map("unknown", "s1")])), InvalidInputError);
    assert.throws(() => check(input([proof("unknown", 1, "pass")])), InvalidInputError);
    assert.throws(() => check(input([revise("unknown", "must", "test", "src")])), InvalidInputError);
  });
});

// ─── Limits ───

describe("core: limits", () => {
  test("100000 events is valid", () => {
    const events: CoreEvent[] = [];
    for (let i = 0; i < 100_000; i++) {
      events.push(note("x"));
    }
    const result = check(input(events));
    assert.equal(result.outcome, "empty");
  });

  test("100001 events is invalid", () => {
    const events: CoreEvent[] = [];
    for (let i = 0; i < 100_001; i++) {
      events.push(note("x"));
    }
    assert.throws(() => check(input(events)), InvalidInputError);
  });

  test("prototype-like names are handled safely", () => {
    const result = check(input([
      add("constructor", "must", "test", "src"),
      add("prototype", "must", "test", "lib"),
      add("hasownproperty", "must", "test", "app"),
      map("constructor", "s1"),
      proof("constructor", 1, "pass"),
      map("prototype", "s2"),
      proof("prototype", 1, "pass"),
      map("hasownproperty", "s3"),
      proof("hasownproperty", 1, "pass"),
    ]));
    assert.equal(result.outcome, "complete");
    assert.equal(result.rows.length, 3);
  });
});

// ─── Overall outcome priority ───

describe("core: outcome priority", () => {
  test("conflict takes priority over failed", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      add("b", "forbid", "test", "src"),  // conflict with a
      add("c", "must", "build", "lib"),
      map("c", "s1"),
      proof("c", 1, "fail"),               // failed
    ]));
    assert.equal(result.outcome, "conflict");
  });

  test("failed takes priority over incomplete", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "fail"),               // failed
      add("b", "must", "build", "lib"),    // unmapped → incomplete
    ]));
    assert.equal(result.outcome, "failed");
  });

  test("incomplete takes priority over complete", () => {
    const result = check(input([
      add("a", "must", "test", "src"),
      map("a", "s1"),
      proof("a", 1, "pass"),               // proven
      add("b", "must", "build", "lib"),    // unmapped → incomplete
    ]));
    assert.equal(result.outcome, "incomplete");
  });
});

// ─── Row order ───

describe("core: row ordering", () => {
  test("rows follow original add order", () => {
    const result = check(input([
      add("zebra", "must", "test", "src"),
      add("alpha", "must", "build", "lib"),
      add("mongo", "must", "deploy", "app"),
      map("zebra", "s1"),
      proof("zebra", 1, "pass"),
      map("alpha", "s2"),
      proof("alpha", 1, "pass"),
      map("mongo", "s3"),
      proof("mongo", 1, "pass"),
    ]));
    assert.deepEqual(result.rows.map((r) => r.id), ["zebra", "alpha", "mongo"]);
  });
});
