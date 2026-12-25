import { amendRun, cancelRun, decideApproval, expireApprovals, requeueRun, resumeRun, startRun } from "@/engine/actions";
import type { EngineDeps } from "@/engine/deps";
import { promote, rollBack, startEval } from "@/engine/releases";
import { LEASE_MS, workOnce } from "@/engine/worker";
import { after, NOW, type ManualClock } from "@/lib/clock";
import { SYSTEM, type ModelId, type PromptId, type WorkflowId } from "@/lib/types";
import { promptVersions } from "@/prompts/versions";
import { personById } from "../people";
import { officeTime } from "./office-time";

const WORKER = "worker-1";
const OPUS: ModelId = "claude-opus-5-6";
const SONNET: ModelId = "claude-sonnet-5-6";
const HAIKU: ModelId = "claude-haiku-5-5";

type Happening = { at: string; act(): Promise<unknown> };

/**
 * Two weeks at the company, replayed through the real engine with a clock moved by hand. Only the causes are written
 * down here: who started what, and what broke. Every status, cost, retry and total comes out of the engine.
 */
export async function replayHistory(deps: EngineDeps, clock: ManualClock) {
  const { store } = deps;
  const person = (id: string) => personById(id)!;
  const happenings: Happening[] = [];
  const on = (at: string, act: Happening["act"]) => happenings.push({ at: officeTime(at), act });

  const start = (at: string, workflowId: WorkflowId, claimId: string, by = SYSTEM) => on(at, () => startRun(deps, { workflowId, claimId, by }));
  const release = (at: string, promptId: PromptId, version: number, model: ModelId, by: string, reason: string) =>
    on(at, () => promote(deps, promptId, person(by), { version, model }, reason));
  const evaluate = (at: string, promptId: PromptId, version: number, model: ModelId, by = SYSTEM) =>
    on(at, () => startEval(deps, deps.models, promptId, { version, model }, by));

  /** The newest run of a workflow for a claim. */
  async function runFor(workflowId: WorkflowId, claimId: string) {
    return (await store.runs()).filter((run) => run.workflowId === workflowId && run.claimId === claimId).at(-1)!;
  }
  const decide = (at: string, claimId: string, by: string, decision: "approve" | "reject", note: string) =>
    on(at, async () => {
      const approval = (await store.approvals()).find(({ status, action }) => status === "pending" && action.args.claimId === claimId)!;
      await decideApproval(deps, approval.id, person(by), { decision, note, actionHash: approval.actionHash });
    });

  for (const version of promptVersions) happenings.push({ at: version.createdAt, act: () => store.addPromptVersion(version) });
  for (const promptId of ["notice-reader", "coverage-reader", "estimate-reviewer", "letter-writer"] as const) {
    on("12-09 11:00", () =>
      store.addRelease({
        id: deps.newId("release"),
        promptId,
        version: 1,
        model: OPUS,
        kind: "first",
        by: "graham",
        at: clock.now().toISOString(),
        reason: "First version, before there was anything to compare with",
        evalRunId: null,
      }),
    );
  }

  // Prompts and evals.
  evaluate("12-11 15:30", "letter-writer", 1, OPUS, "theo");
  evaluate("12-11 15:32", "letter-writer", 2, SONNET, "theo");
  release("12-11 15:45", "letter-writer", 2, SONNET, "graham", "Stops invented promises, and costs less");
  evaluate("12-14 08:10", "notice-reader", 1, OPUS, "renata");
  evaluate("12-14 08:12", "notice-reader", 2, SONNET, "renata");
  release("12-14 08:30", "notice-reader", 2, SONNET, "marisol", "Leaves unknown dates empty and ignores orders in the text");
  evaluate("12-15 10:20", "letter-writer", 2, SONNET, "theo");
  evaluate("12-15 10:22", "letter-writer", 3, SONNET, "theo");
  release("12-15 11:00", "letter-writer", 3, SONNET, "marisol", "Customers asked for a warmer tone");
  evaluate("12-15 16:10", "estimate-reviewer", 1, OPUS, "theo");
  evaluate("12-15 16:12", "estimate-reviewer", 2, OPUS, "theo");
  release("12-15 16:30", "estimate-reviewer", 2, OPUS, "graham", "Finds the same work listed twice");
  on("12-16 09:10", () => rollBack(deps, "letter-writer", person("graham"), "Version 3 promises payment dates nobody confirmed"));
  evaluate("12-16 11:00", "letter-writer", 2, SONNET, "theo");
  evaluate("12-16 11:02", "letter-writer", 3, SONNET, "theo");
  evaluate("12-22 08:00", "notice-reader", 2, OPUS);
  evaluate("12-22 08:02", "notice-reader", 2, SONNET);
  evaluate("12-22 08:04", "notice-reader", 2, HAIKU);
  evaluate("12-22 08:06", "coverage-reader", 1, OPUS);
  evaluate("12-22 08:08", "coverage-reader", 1, SONNET);
  evaluate("12-22 08:10", "coverage-reader", 1, HAIKU);
  evaluate("12-22 08:12", "estimate-reviewer", 1, OPUS);
  evaluate("12-22 08:14", "estimate-reviewer", 2, OPUS);
  evaluate("12-22 08:16", "estimate-reviewer", 2, SONNET);
  evaluate("12-22 08:18", "letter-writer", 2, SONNET);
  evaluate("12-22 08:20", "letter-writer", 3, SONNET);
  evaluate("12-22 08:22", "letter-writer", 4, SONNET, "renata");
  evaluate("12-22 08:24", "letter-writer", 4, HAIKU, "renata");

  // New notices arrive by themselves.
  start("12-10 09:14", "claim-intake", "PB-4401");
  start("12-10 10:02", "claim-intake", "PB-4402");
  start("12-11 09:31", "claim-intake", "PB-4403");
  start("12-11 11:48", "claim-intake", "PB-4404");
  start("12-12 21:37", "claim-intake", "PB-4405");
  start("12-14 08:52", "claim-intake", "PB-4406");
  start("12-14 10:20", "claim-intake", "PB-4407");
  start("12-15 09:05", "claim-intake", "PB-4408");
  start("12-16 08:41", "claim-intake", "PB-4409");
  start("12-16 13:16", "claim-intake", "PB-4410");
  start("12-17 08:33", "claim-intake", "PB-4411");
  start("12-18 07:58", "claim-intake", "PB-4412");
  start("12-18 10:44", "claim-intake", "PB-4413");
  start("12-19 11:09", "claim-intake", "PB-4414");
  start("12-21 09:27", "claim-intake", "PB-4415");
  start("12-21 10:12", "claim-intake", "PB-4416");

  start("12-10 14:05", "coverage-check", "PB-4401", "renata");
  start("12-10 15:32", "coverage-check", "PB-4402", "renata");
  start("12-11 16:30", "coverage-check", "PB-4404", "theo");
  start("12-14 09:40", "coverage-check", "PB-4405", "renata");
  start("12-15 15:03", "coverage-check", "PB-4408", "theo");
  start("12-16 15:26", "coverage-check", "PB-4409", "renata");
  start("12-17 13:30", "coverage-check", "PB-4411", "theo");
  // Another worker takes this run and stops responding. Its lease runs out five minutes later.
  on("12-17 13:30", () => store.claimTask("worker-2", clock.now().toISOString(), after(clock.now().toISOString(), LEASE_MS)));
  start("12-18 12:35", "coverage-check", "PB-4412", "renata");
  start("12-21 08:15", "coverage-check", "PB-4414", "theo");

  start("12-14 09:10", "estimate-review", "PB-4401", "theo");
  start("12-15 09:20", "estimate-review", "PB-4402", "theo");
  start("12-15 09:24", "estimate-review", "PB-4402", "renata");
  on("12-15 09:31", async () => cancelRun(deps, (await runFor("estimate-review", "PB-4402")).id, person("renata"), "Theo already started this review"));
  decide("12-15 11:05", "PB-4402", "marisol", "approve", "Roof and ceiling match the photos. Gutters stay on hold.");
  start("12-16 10:00", "estimate-review", "PB-4403", "renata");
  start("12-17 09:30", "estimate-review", "PB-4405", "renata");
  on("12-17 10:15", async () => amendRun(deps, (await runFor("estimate-review", "PB-4405")).id, person("renata"), { amountCents: 2_200_000 }));
  decide("12-17 11:02", "PB-4405", "graham", "approve", "First payment only. The rest after the wiring inspection.");
  start("12-17 11:30", "estimate-review", "PB-4407", "theo");
  start("12-18 09:30", "estimate-review", "PB-4411", "renata");
  start("12-21 09:00", "estimate-review", "PB-4414", "theo");
  start("12-21 09:20", "estimate-review", "PB-4412", "renata");
  start("12-21 10:30", "estimate-review", "PB-4413", "theo");
  decide("12-21 13:40", "PB-4412", "marisol", "reject", "Ask the contractor for the moisture readings first.");
  start("12-21 15:10", "estimate-review", "PB-4412", "renata");
  on("12-22 15:30", async () => {
    const run = await runFor("estimate-review", "PB-4412");
    if (run.status === "budget_hold") await resumeRun(deps, run.id, person("renata"));
  });
  start("12-22 14:05", "estimate-review", "PB-4416", "marisol");
  start("12-23 09:05", "estimate-review", "PB-4409", "theo");

  start("12-15 14:30", "customer-update", "PB-4401", "renata");
  start("12-15 15:10", "customer-update", "PB-4403", "renata");
  start("12-15 15:20", "customer-update", "PB-4404", "theo");
  for (const claimId of ["PB-4403", "PB-4404"]) {
    on("12-16 09:20", async () => requeueRun(deps, (await runFor("customer-update", claimId)).id, person("renata"), "Version 2 is back"));
  }
  start("12-16 14:10", "customer-update", "PB-4402", "theo");
  start("12-17 10:30", "customer-update", "PB-4408", "theo");
  start("12-18 09:15", "customer-update", "PB-4405", "renata");
  start("12-22 15:20", "customer-update", "PB-4412", "renata");

  // The model is busy and asks for a four-minute pause, so this one is still waiting at 10:30.
  start("12-23 10:28", "claim-intake", "PB-4417");

  happenings.sort((a, b) => a.at.localeCompare(b.at));
  for (const { at, act } of happenings) {
    await workUntil(deps, clock, at);
    clock.moveTo(at);
    await act();
  }
  await workUntil(deps, clock, NOW);
  clock.moveTo(NOW);
  // Started this minute. No worker has taken it yet.
  await startRun(deps, { workflowId: "customer-update", claimId: "PB-4411", by: "theo" });
}

/** Does everything that falls due before the given moment, in the order it falls due. */
async function workUntil(deps: EngineDeps, clock: ManualClock, moment: string) {
  for (;;) {
    const tasks = (await deps.store.tasks()).flatMap(({ status, runAfter, leaseUntil }) =>
      status === "queued" ? [runAfter] : status === "leased" ? [leaseUntil!] : [],
    );
    const expiries = (await deps.store.approvals()).flatMap(({ status, expiresAt }) => (status === "pending" ? [expiresAt] : []));
    const next = [...tasks, ...expiries].sort()[0];
    if (!next || next >= moment || clock.now().toISOString() >= moment) return;
    clock.moveTo(next);
    await expireApprovals(deps);
    await workOnce(deps, WORKER);
  }
}
