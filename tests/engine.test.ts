import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { amendRun, askAgain, cancelRun, decideApproval, expireApprovals, requeueRun, resumeRun } from "@/engine/actions";
import { hashAction } from "@/engine/approval-policy";
import { RetryableError } from "@/engine/errors";
import { LEASE_MS, workOnce, workUntilIdle } from "@/engine/worker";
import { after } from "@/lib/clock";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { ToolFailure } from "@/mcp/company-records";
import { memoryStore } from "@/store/memory-store";
import { sqlStore } from "@/store/sql-store";
import type { Store } from "@/store/store";
import { estimateReview } from "@/workflows/estimate-review";
import { workflows } from "@/workflows";
import { person, testEngine } from "./support/engine";
import { openDatabase } from "./support/database";

const TABLES = "runs, run_states, run_events, tasks, model_calls, spend_reservations, approvals, prompt_versions, releases, eval_runs";
let db: PGlite;
beforeAll(async () => void (db = await openDatabase()));
afterAll(() => db.close());

/** Empties the database between tests. The append-only triggers have to be switched off for that. */
async function emptySqlStore(): Promise<Store> {
  await db.exec(`set session_replication_role = replica; truncate ${TABLES}; set session_replication_role = origin;`);
  return sqlStore(db);
}

const failing = (tool: string, times: number, when: "before" | "after", retryable = true) => {
  let left = times;
  return { [when]: (name: string) => { if (name === tool && left-- > 0) throw new ToolFailure("down", "Not available", retryable); } };
};

/** Every rule below must hold in memory and in Postgres. */
describe.each([
  ["memory", async () => memoryStore()],
  ["postgres", emptySqlStore],
])("engine on %s", (_name, newStore) => {
  it("runs a workflow to its end and keeps every step", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4401");
    await engine.finish();
    const run = await engine.store.run(id);
    expect(run).toMatchObject({ status: "completed", outcome: "Paid", stepId: "paid" });
    expect(engine.company.payments()).toEqual([{ paymentId: "pay-1", claimId: "PB-4401", amountCents: 403_000, repeated: false }]);
    const events = await engine.store.events(id);
    expect(events.map(({ sequence }) => sequence)).toEqual(events.map((_, index) => index + 1));
    expect(events.at(-1)!.type).toBe("run_completed");
  });

  it("resumes after a crash without paying twice", async () => {
    const store = await newStore();
    const engine = await testEngine({ store });
    const { id } = await engine.start("estimate-review", "PB-4401");
    while ((await store.run(id))!.stepId !== "issue-payment") await workOnce(engine.deps, "worker-1");

    // The payment goes through, and the worker dies before it can save that.
    const dying: Store = { ...store, commit: () => Promise.reject(new Error("The process was killed")) };
    await expect(workOnce({ ...engine.deps, store: dying }, "worker-1")).rejects.toThrow("killed");
    expect(engine.company.payments()).toHaveLength(1);
    expect((await store.run(id))!.stepId).toBe("issue-payment");

    // Nobody else may touch the step until the lease runs out.
    expect(await workOnce(engine.deps, "worker-2")).toBe(false);
    engine.clock.advance(LEASE_MS);
    await engine.finish("worker-2");
    expect(await store.run(id)).toMatchObject({ status: "completed", state: { results: { "issue-payment": { repeated: true } } } });
    expect(engine.company.payments()).toHaveLength(1);
    expect(await engine.typesOf(id)).toContain("lease_expired");
  });

  it("retries a payment whose reply was lost, and pays once", async () => {
    const engine = await testEngine({ store: await newStore(), hooks: failing("issue_payment", 1, "after") });
    const { id } = await engine.start("estimate-review", "PB-4401");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("completed");
    expect(engine.company.payments()).toHaveLength(1);
    const calls = (await engine.store.events(id)).filter(({ type, data }) => type === "tool_called" && data.tool === "issue_payment");
    expect(calls).toHaveLength(2);
    expect(calls[0].data.idempotencyKey).toBe(calls[1].data.idempotencyKey);
  });

  it("puts a run aside after its last attempt, and a person can requeue it", async () => {
    const engine = await testEngine({ store: await newStore(), hooks: failing("issue_payment", 4, "before") });
    const { id } = await engine.start("estimate-review", "PB-4401");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("dead_letter");
    expect((await engine.typesOf(id)).filter((type) => type === "retry_scheduled")).toHaveLength(3);
    expect((await engine.store.tasks()).at(-1)).toMatchObject({ status: "dead", attempt: 4, lastError: "issue_payment: Not available" });
    await requeueRun(engine.deps, id, person("theo"), "The service is back");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("completed");
  });

  it("does not retry a permanent error", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("claim-intake", "PB-4415");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("failed");
    expect(await engine.typesOf(id)).not.toContain("retry_scheduled");
  });

  it("gives each task to one worker", async () => {
    const engine = await testEngine({ store: await newStore() });
    await engine.start("claim-intake", "PB-4401");
    const now = engine.clock.now().toISOString();
    const claims = await Promise.all(["a", "b", "c"].map((worker) => engine.store.claimTask(worker, now, after(now, LEASE_MS))));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("refuses a late save from a worker that lost its lease", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("claim-intake", "PB-4401");
    const now = engine.clock.now().toISOString();
    const old = (await engine.store.claimTask("slow", now, after(now, 1000)))!;
    const run = (await engine.store.run(id))!;
    engine.clock.advance(1000);
    const later = engine.clock.now().toISOString();
    await engine.store.claimTask("fast", later, after(later, LEASE_MS));
    await expect(engine.store.commit({ at: later, run, events: [], finishTask: { task: old.task, status: "done" } })).rejects.toThrow("no longer held");
    expect((await engine.store.run(id))!.revision).toBe(run.revision);
  });

  it("dead-letters a run whose workers keep dying", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("claim-intake", "PB-4401");
    for (let attempt = 0; attempt < 3; attempt++) {
      const now = engine.clock.now().toISOString();
      await engine.store.claimTask("dying", now, after(now, LEASE_MS));
      engine.clock.advance(LEASE_MS);
    }
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("dead_letter");
  });

  it("stops before a call that could pass the daily budget, and resumes the next day", async () => {
    const small = workflows.map((workflow) => (workflow.id === "claim-intake" ? { ...workflow, dailyBudgetNanos: 60_000_000 } : workflow));
    const engine = await testEngine({ store: await newStore(), workflows: small });
    await engine.start("claim-intake", "PB-4401");
    await engine.start("claim-intake", "PB-4402");
    const third = await engine.start("claim-intake", "PB-4403");
    await engine.finish();
    const spent = (await engine.store.modelCalls()).reduce((sum, { costNanos }) => sum + costNanos, 0);
    expect(spent).toBeLessThanOrEqual(60_000_000);
    expect((await engine.store.run(third.id))!.status).toBe("budget_hold");
    expect((await engine.store.modelCalls()).some(({ runId }) => runId === third.id)).toBe(false);

    await resumeRun(engine.deps, third.id, person("theo"));
    await engine.finish();
    expect((await engine.store.run(third.id))!.status).toBe("budget_hold");
    engine.clock.advance(24 * 60 * 60_000);
    await resumeRun(engine.deps, third.id, person("theo"));
    await engine.finish();
    expect((await engine.store.run(third.id))!.status).toBe("completed");
  });

  it("counts money set aside by calls still in progress", async () => {
    const engine = await testEngine({ store: await newStore() });
    await engine.start("claim-intake", "PB-4401");
    await engine.start("claim-intake", "PB-4402");
    const [one, two] = await engine.store.tasks();
    const now = engine.clock.now().toISOString();
    const ask = (taskId: string, at = now) =>
      engine.store.reserveSpend({ taskId, workflowId: "claim-intake", day: "2026-12-23", amountNanos: 60, limitNanos: 100, now: at, expiresAt: after(at, 1000) });
    expect((await Promise.all([ask(one.id), ask(two.id)])).sort()).toEqual([false, true]);
    // Money set aside by a worker that died comes free when its lease ends.
    expect(await ask(two.id, after(now, 1000))).toBe(true);
  });

  it("waits for approval of a large payment and pays after it", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("waiting_approval");
    expect(engine.company.payments()).toHaveLength(0);
    await engine.approve();
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("completed");
    expect(engine.company.payments()).toMatchObject([{ amountCents: 628_000 }]);
  });

  it("lets only another approver decide, and only once", async () => {
    const engine = await testEngine({ store: await newStore() });
    await engine.start("estimate-review", "PB-4402", "marisol");
    await engine.finish();
    const { id, actionHash } = await engine.pending();
    const decide = (by: string) => decideApproval(engine.deps, id, person(by), { decision: "approve", actionHash, note: "Checked" });
    await expect(decide("theo")).rejects.toMatchObject({ status: 403 });
    await expect(decide("june")).rejects.toMatchObject({ status: 403 });
    await expect(decide("marisol")).rejects.toThrow("someone else has to decide");
    await decide("graham");
    await expect(decide("graham")).rejects.toMatchObject({ status: 409 });
  });

  it("asks again when the amount changes, and the old approval is worthless", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4405");
    await engine.finish();
    const first = await engine.pending();
    await expect(amendRun(engine.deps, id, person("renata"), { amountCents: 99_000_000 })).rejects.toMatchObject({ status: 422 });
    await amendRun(engine.deps, id, person("renata"), { amountCents: 2_200_000 });
    await engine.finish();
    const second = await engine.pending();
    expect(second.actionHash).not.toBe(first.actionHash);
    expect(second.requestedBy).toBe("renata");
    const stale = { decision: "approve", actionHash: first.actionHash, note: "Checked" } as const;
    await expect(decideApproval(engine.deps, first.id, person("marisol"), stale)).rejects.toMatchObject({ status: 409 });
    await expect(decideApproval(engine.deps, second.id, person("marisol"), stale)).rejects.toMatchObject({ status: 409 });
    await engine.approve();
    await engine.finish();
    expect(engine.company.payments()).toMatchObject([{ amountCents: 2_200_000 }]);
  });

  it("needs no approval once the amount is lowered under the limit", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    await amendRun(engine.deps, id, person("theo"), { amountCents: 500_000 });
    await engine.finish();
    expect(await engine.typesOf(id)).toContain("approval_not_needed");
    expect((await engine.store.run(id))!.status).toBe("completed");
  });

  it("lets a request expire, and a person can ask again", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    engine.clock.advance(24 * 60 * 60_000);
    await expect(engine.approve()).rejects.toThrow("expired");
    expect((await engine.store.run(id))!.status).toBe("approval_expired");
    expect(await expireApprovals(engine.deps)).toBe(0);
    await askAgain(engine.deps, id, person("theo"));
    await engine.finish();
    await engine.approve();
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("completed");
  });

  it("does not pay on an approval that expired before the payment ran", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    await engine.approve();
    engine.clock.advance(25 * 60 * 60_000);
    await engine.finish();
    expect(engine.company.payments()).toHaveLength(0);
    expect((await engine.store.run(id))!.status).toBe("waiting_approval");
  });

  it("stops a large payment even when the workflow has no approval step", async () => {
    const careless = { ...estimateReview, steps: estimateReview.steps.map((step) => (step.id === "choose-payment" ? { ...step, branches: [{ label: "Pay", next: "issue-payment" }] } : step)) };
    const engine = await testEngine({ store: await newStore(), workflows: [careless as typeof estimateReview] });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    expect(await engine.store.run(id)).toMatchObject({ status: "waiting_approval", stepId: "issue-payment" });
    expect(engine.company.payments()).toHaveLength(0);
  });

  it("cancels a waiting run with its request and its task", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("estimate-review", "PB-4402");
    await engine.finish();
    await cancelRun(engine.deps, id, person("theo"), "Started twice");
    expect((await engine.store.approvals())[0].status).toBe("superseded");
    const queued = await engine.start("claim-intake", "PB-4401");
    await cancelRun(engine.deps, queued.id, person("theo"), "Wrong claim");
    expect(await workUntilIdle(engine.deps, "worker-1")).toBe(0);
    await expect(cancelRun(engine.deps, id, person("theo"), "Again")).rejects.toMatchObject({ status: 409 });
  });

  it("charges for refused answers and never uses them", async () => {
    const engine = await testEngine({ store: await newStore() });
    await engine.store.addRelease({ id: "bad", promptId: "letter-writer", version: 3, model: "claude-sonnet-5-6", kind: "first", by: "graham", at: engine.clock.now().toISOString(), reason: "Test", evalRunId: null });
    const { id } = await engine.start("customer-update", "PB-4403");
    await engine.finish();
    expect((await engine.store.run(id))!.status).toBe("dead_letter");
    const calls = await engine.store.modelCalls();
    expect(calls.map(({ accepted }) => accepted)).toEqual([false, false, false]);
    expect(calls.every(({ costNanos }) => costNanos > 0)).toBe(true);
    expect(engine.company.letters()).toEqual([]);
  });

  it("keeps customer data and secrets out of the history", async () => {
    const engine = await testEngine({ store: await newStore() });
    const { id } = await engine.start("claim-intake", "PB-4401");
    await engine.finish();
    const history = JSON.stringify(await engine.store.events(id));
    for (const secret of ["Colleen", "colleen.marsh", "acct-example", "dishwasher burst"]) expect(history).not.toContain(secret);
    expect(history).toContain("PB-4401");
  });
});

it("waits as long as the model asks before a retry", async () => {
  const recorded = recordedProvider(recordings);
  let first = true;
  const engine = await testEngine({
    models: {
      source: "recorded",
      ask(request) {
        if (!first) return recorded.ask(request);
        first = false;
        throw new RetryableError("Busy", 90_000);
      },
    },
  });
  await engine.start("claim-intake", "PB-4401");
  await workUntilIdle(engine.deps, "worker-1");
  const [waiting] = (await engine.store.tasks()).filter(({ status }) => status === "queued");
  expect(waiting.runAfter).toBe(after(engine.clock.now().toISOString(), 90_000));
});

it("gives another hash for any change in the action", () => {
  const action = { runId: "r", stepId: "s", tool: "issue_payment", args: { claimId: "PB-4401", amountCents: 1 } };
  const hashes = [action, { ...action, runId: "r2" }, { ...action, args: { ...action.args, amountCents: 2 } }].map(hashAction);
  expect(new Set(hashes).size).toBe(3);
  expect(hashAction({ ...action, args: { amountCents: 1, claimId: "PB-4401" } })).toBe(hashes[0]);
});
