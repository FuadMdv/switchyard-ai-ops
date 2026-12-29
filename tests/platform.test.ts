import { beforeAll, describe, expect, it } from "vitest";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { manualClock, NOW, officeDay } from "@/lib/clock";
import { seededRandom } from "@/lib/random";
import { WORKFLOW_IDS } from "@/lib/types";
import { DEFAULT_PERSON } from "@/server/people";
import { createPlatform } from "@/server/platform";
import { createService } from "@/server/service";
import { approvalsView } from "@/server/views/approvals";
import { homeView } from "@/server/views/home";
import { runBoard } from "@/server/views/run-board";
import { shareOut } from "@/components/spend/share-out";
import { overview } from "@/server/views/overview";
import { promptDetail, promptsView } from "@/server/views/prompts";
import { queueView } from "@/server/views/queue";
import { listRuns, runDetail } from "@/server/views/runs";
import { spendView } from "@/server/views/spend";
import { toolsView, workflowsView } from "@/server/views/workflows";
import { person } from "./support/engine";

const open = async () => {
  const clock = manualClock(NOW);
  return { clock, platform: await createPlatform({ clock, random: seededRandom(1), models: recordedProvider(recordings) }) };
};

let platform: Awaited<ReturnType<typeof createPlatform>>;
beforeAll(async () => void ({ platform } = await open()));

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe("the example data", () => {
  it("is the same every time", async () => {
    const again = (await open()).platform;
    expect(await again.deps.store.events()).toEqual(await platform.deps.store.events());
  });

  it("covers two weeks and every kind of ending", async () => {
    const runs = await platform.deps.store.runs();
    expect(runs.length).toBeGreaterThanOrEqual(40);
    expect(new Set(runs.map(({ workflowId }) => workflowId)).size).toBe(WORKFLOW_IDS.length);
    const statuses = new Set(runs.map(({ status }) => status));
    for (const status of ["completed", "waiting_approval", "approval_expired", "dead_letter", "failed", "rejected", "canceled", "retrying", "queued"]) {
      expect(statuses).toContain(status);
    }
    const types = new Set((await platform.deps.store.events()).map(({ type }) => type));
    for (const type of ["budget_blocked", "resumed", "lease_expired", "amended", "requeued"]) expect(types).toContain(type);
  });

  it("has nothing in the future", async () => {
    for (const { at } of await platform.deps.store.events()) expect(at <= NOW).toBe(true);
  });

  it("adds up: saved payments, receipts, costs and budgets", async () => {
    const { store } = platform.deps;
    const paid = (await store.runs()).flatMap(({ state }) => (state.results["issue-payment"] ? [(state.results["issue-payment"] as { amountCents: number }).amountCents] : []));
    expect(sum(paid)).toBe(sum(platform.company.payments().map(({ amountCents }) => amountCents)));
    const calls = await store.modelCalls();
    const { workflows } = await workflowsView(platform);
    for (const { id, dailyBudgetDollars } of workflows) {
      for (const day of new Set(calls.map(({ at }) => officeDay(at)))) {
        const spent = sum(calls.filter((call) => call.workflowId === id && officeDay(call.at) === day).map(({ costNanos }) => costNanos));
        expect(spent / 1e9).toBeLessThanOrEqual(dailyBudgetDollars);
      }
    }
  });

  it("holds no customer names in the history", async () => {
    const history = JSON.stringify(await platform.deps.store.events());
    for (const name of ["Colleen", "Dziedzic", "Pruitt", "@mail.example", "acct-example"]) expect(history).not.toContain(name);
  });
});

describe("the screens' data", () => {
  it("agrees between screens", async () => {
    const [home, spend, { runs, total }] = [await overview(platform), await spendView(platform), await listRuns(platform)];
    const { completed, moving, stuck, ended } = home.totals;
    expect(completed + moving + stuck + ended).toBe(total);
    expect(sum(home.days.map(({ started }) => started))).toBe(total);
    for (const day of home.days) expect(day.completed + day.moving + day.stuck + day.ended).toBe(day.started);
    for (const figure of [home.spentDollars, sum(spend.days.map((day) => day.totalDollars)), sum(spend.byModel.map(({ dollars }) => dollars)), sum(spend.byPrompt.map(({ dollars }) => dollars)), sum(runs.map((run) => run.costDollars))]) {
      expect(figure).toBeCloseTo(spend.totalDollars, 9);
    }
    expect((await approvalsView(platform, person("graham"))).pendingCents).toBe(home.waitingCents);
  });

  it("counts every run once on the board", async () => {
    const [board, { totals, needsYou }] = [await runBoard(platform, person("graham")), await overview(platform)];
    const { runs, alone, person: neededPerson, moving } = board.totals;
    expect(alone + neededPerson + moving).toBe(runs);
    expect(sum(board.days.map((day) => board.runs.filter((run) => run.day === day).length))).toBe(runs);
    expect({ runs, moving }).toEqual({ runs: totals.runs, moving: totals.moving });
    const waiting = board.runs.filter(({ waits }) => waits);
    expect(waiting.map(({ id }) => id).sort()).toEqual(needsYou.map(({ id }) => id).sort());
    expect(waiting.every(({ how }) => how === "person")).toBe(true);
  });

  it("shows every run that needs a person on the home screen, once", async () => {
    const [home, { waitingCents, needsYou }] = [await homeView(platform, person("graham")), await overview(platform)];
    expect(home.waiting.map(({ id }) => id).sort()).toEqual(needsYou.map(({ id }) => id).sort());
    expect(home.waiting.slice(0, home.payments.length).map(({ id }) => id)).toEqual(home.payments.map(({ runId }) => runId));
    expect(sum(home.payments.map(({ amountCents }) => amountCents))).toBe(waitingCents);
    expect(home.decisions.find(({ claimId }) => claimId === "PB-4412")).toMatchObject({ status: "rejected", decidedBy: "Marisol Vega" });
  });

  it("splits the bill and the queue into parts that add up", async () => {
    const [spend, queue] = [await spendView(platform), await queueView(platform)];
    for (const groups of [spend.byWorkflow, spend.byModel]) {
      expect(sum(groups.map(({ dollars }) => dollars))).toBeCloseTo(spend.totalDollars, 9);
      expect(sum(groups.map(({ refusedDollars }) => refusedDollars))).toBeCloseTo(spend.refusedDollars, 9);
    }
    expect(sum(shareOut(spend.byWorkflow.map(({ dollars }) => dollars), 400))).toBe(400);
    const { steps, done, deadEver } = queue.totals;
    expect(queue.totals.firstTry + queue.retried.length + queue.dead.length).toBe(done + deadEver);
    expect(done + deadEver + queue.due.length + queue.scheduled.length + queue.leased.length).toBe(steps);
  });

  it("opens with a payment the first person may decide", async () => {
    const [first] = (await homeView(platform, person(DEFAULT_PERSON))).payments;
    expect(first).toMatchObject({ claimId: "PB-4416", canDecide: true, evidence: { heldCents: 240_000, payableCents: 1_220_000 } });
    expect((await homeView(platform, person("marisol"))).payments[0].canDecide).toBe(false);
  });

  it("keeps customer data from a viewer", async () => {
    const [waiting] = (await approvalsView(platform, person("june"))).pending;
    expect(waiting).toMatchObject({ evidence: null, canDecide: false });
    expect(JSON.stringify([await homeView(platform, person("june")), await runBoard(platform, person("june"))])).not.toMatch(/Achterberg|Dziedzic|golf balls/);
    const seen = await runDetail(platform, person("june"), waiting.runId);
    expect(seen.result).toBeNull();
    expect(seen.actions).toEqual([]);
    expect(JSON.stringify(seen)).not.toMatch(/Achterberg|Dziedzic|golf balls/);
    expect((await runDetail(platform, person("theo"), waiting.runId)).result?.customerName).toBeTruthy();
  });

  it("shows how the waiting amount came about", async () => {
    const { pending } = await approvalsView(platform, person("graham"));
    for (const { amountCents, evidence } of pending) expect(evidence!.payableCents).toBe(amountCents);
    expect(pending.every(({ canDecide }) => canDecide)).toBe(true);
  });

  it("draws every run on its workflow", async () => {
    for (const { id, status } of (await listRuns(platform)).runs) {
      const { steps } = await runDetail(platform, person("marisol"), id);
      const standing = steps.filter(({ state }) => ["current", "waiting", "failed"].includes(state));
      expect(standing).toHaveLength(["completed", "rejected", "canceled"].includes(status) ? 0 : 1);
    }
  });

  it("knows which letter prompt may go live", async () => {
    const { candidates, recordedNote, rollbackTo } = await promptDetail(platform, "letter-writer");
    const find = (version: number) => candidates.find((item) => item.version === version && item.model === "claude-sonnet-5-6")!;
    expect(find(2).isInUse).toBe(true);
    expect(find(3).blockers.length).toBeGreaterThan(0);
    expect(find(4).blockers).toEqual([]);
    expect(recordedNote).toContain("written by hand");
    expect(rollbackTo).toMatchObject({ version: 1 });
    for (const prompt of await promptsView(platform)) expect(prompt.eval).not.toBeNull();
  });

  it("lists the tools the server describes", async () => {
    const tools = await toolsView(platform);
    expect(tools.find(({ name }) => name === "issue_payment")!.allowedIn).toEqual(["estimate-review"]);
  });
});

describe("what people do", () => {
  it("is refused without the role", async () => {
    const service = createService(platform);
    const start = { workflowId: "claim-intake", claimId: "PB-4401" } as const;
    await expect(service.startRun(person("june"), start)).rejects.toMatchObject({ status: 403 });
    await expect(service.tick(person("june"))).rejects.toMatchObject({ status: 403 });
    await expect(service.runEval(person("june"), "letter-writer", { version: 2, model: "claude-opus-5-6" })).rejects.toMatchObject({ status: 403 });
    await expect(service.decide(person("theo"), "AP-201", { decision: "approve", actionHash: "0".repeat(64), note: "Checked" })).rejects.toMatchObject({ status: 403 });
    await expect(service.rollBack(person("theo"), "letter-writer", "Bad letters")).rejects.toMatchObject({ status: 403 });
  });

  it("continues the example where it stopped", async () => {
    const fresh = await open();
    const service = createService(fresh.platform);
    const { dead } = await queueView(fresh.platform);
    const letterStore = dead.find(({ stepId }) => stepId === "issue-payment")!;
    expect(await service.actOnRun(person("theo"), letterStore.runId, { action: "requeue", reason: "The service is back" })).toMatchObject({ status: "completed" });

    const { pending } = await approvalsView(fresh.platform, person("marisol"));
    const own = pending.find(({ canDecide }) => !canDecide)!;
    expect(own.objection).toContain("someone else");
    const other = pending.find(({ canDecide }) => canDecide)!;
    const decided = await service.decide(person("marisol"), other.id, { decision: "approve", actionHash: other.actionHash, note: "Readings look right" });
    expect(decided.status).toBe("completed");

    await expect(service.startRun(person("theo"), { workflowId: "claim-intake", claimId: "PB-4417" })).rejects.toMatchObject({ status: 409 });
    fresh.clock.advance(5 * 60_000);
    await service.tick(person("theo"));
    expect((await overview(fresh.platform)).totals.moving).toBe(0);
  });
});
