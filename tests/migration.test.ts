import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sqlStore } from "@/store/sql-store";
import { authId, openDatabase } from "./support/database";
import { testEngine } from "./support/engine";

const READABLE = ["people", "runs", "run_events", "tasks", "model_calls", "approvals", "prompt_versions", "releases", "eval_runs"];
let db: PGlite;

/** Runs one statement as a signed-in person, or as a visitor when `personId` is null. */
const run = (personId: string | null, statement: string) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [personId && (personId === "stranger" ? "00000000-0000-0000-0000-000000000099" : authId(personId))]);
    await tx.exec(`set local role ${personId ? "authenticated" : "anon"}`);
    return (await tx.query(statement)).rows;
  });

// Real rows, written by the engine: one payment waiting, asked for by an approver.
beforeAll(async () => {
  db = await openDatabase();
  const engine = await testEngine({ store: sqlStore(db) });
  await engine.start("estimate-review", "PB-4402", "marisol");
  await engine.finish();
});
afterAll(() => db.close());

describe("who can read", () => {
  it("nobody without an account", async () => {
    for (const table of [...READABLE, "run_states", "spend_reservations"]) await expect(run(null, `select * from ${table}`)).rejects.toThrow("permission denied");
  });
  it("a signed-in stranger sees no rows", async () => {
    for (const table of [...READABLE, "run_states"]) expect(await run("stranger", `select * from ${table}`)).toEqual([]);
  });
  it("a viewer sees the runs but not the customer data in them", async () => {
    expect(await run("june", "select * from runs")).toHaveLength(1);
    expect(await run("june", "select * from run_states")).toEqual([]);
    expect(await run("theo", "select * from run_states")).toHaveLength(1);
  });
  it("nobody but the server sees money set aside", async () => {
    await expect(run("graham", "select * from spend_reservations")).rejects.toThrow("permission denied");
  });
});

describe("who can write", () => {
  it("no signed-in person, whatever their role", async () => {
    for (const table of [...READABLE, "run_states"]) {
      await expect(run("graham", `delete from ${table}`)).rejects.toThrow("permission denied");
    }
    await expect(run("graham", "update approvals set status = 'approved', decided_by = 'graham'")).rejects.toThrow("permission denied");
    await expect(run("graham", "update people set role = 'approver'")).rejects.toThrow("permission denied");
  });
});

describe("rules even the server cannot break", () => {
  const decide = (by: string, extra = "") => `update approvals set status = 'approved', decided_by = '${by}', decided_at = requested_at + interval '1 hour' ${extra}`;

  it("history, costs, prompts and evals are never rewritten", async () => {
    for (const table of ["run_events", "model_calls", "prompt_versions", "releases", "eval_runs"]) {
      await expect(db.exec(`delete from ${table}`)).rejects.toThrow("cannot be changed");
      await expect(db.exec(`truncate ${table} cascade`)).rejects.toThrow("cannot be changed");
    }
    await expect(db.exec("update prompt_versions set system = 'x'")).rejects.toThrow("cannot be changed");
  });
  it("a request is decided by another approver, in time, for the same action", async () => {
    await expect(db.exec(decide("theo"))).rejects.toThrow("Only an approver");
    await expect(db.exec(decide("marisol"))).rejects.toThrow("their own request");
    await expect(db.exec(decide("graham", ", action = '{}'"))).rejects.toThrow("cannot be changed");
    await expect(db.exec(`update approvals set status = 'approved', decided_by = 'graham', decided_at = expires_at`)).rejects.toThrow("check constraint");
    await expect(db.exec(`update approvals set status = 'approved'`)).rejects.toThrow("check constraint");
    await db.exec(decide("graham"));
    await expect(db.exec(decide("graham"))).rejects.toThrow("already closed");
  });
  it("a run has one open task", async () => {
    const task = (id: string) => `insert into tasks (id, run_id, step_id, max_attempts, run_after, created_at) select '${id}', id, step_id, 3, now(), now() from runs`;
    await db.exec(task("extra-1"));
    await expect(db.exec(task("extra-2"))).rejects.toThrow("one_open_task");
  });
  it("a promotion needs an eval", async () => {
    await expect(
      db.exec("insert into releases (id, prompt_id, version, model, kind, by, at, reason) values ('x', 'letter-writer', 3, 'claude-opus-5-6', 'promote', 'graham', now(), 'No test')"),
    ).rejects.toThrow("check constraint");
  });
});
