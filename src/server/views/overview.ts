import { daysBetween, officeDay } from "@/lib/clock";
import type { Run, RunStatus } from "@/lib/types";
import type { Platform } from "../platform";
import { dollarsOf, runLine } from "./shared";

/** States where nothing moves until a person does something, most urgent first. */
const STUCK: RunStatus[] = ["waiting_approval", "dead_letter", "failed", "budget_hold", "approval_expired"];
const MOVING: RunStatus[] = ["queued", "running", "retrying"];

export async function overview({ deps: { store, clock } }: Platform) {
  const [runs, calls, approvals] = await Promise.all([store.runs(), store.modelCalls(), store.approvals()]);
  const today = officeDay(clock.now());
  const withStatus = (statuses: RunStatus[]) => runs.filter(({ status }) => statuses.includes(status));
  const startedOn = (day: string) => runs.filter(({ createdAt }) => officeDay(createdAt) === day);
  const count = (list: Run[], statuses: RunStatus[]) => list.filter(({ status }) => statuses.includes(status)).length;
  const firstDay = runs.length ? officeDay(runs[0].createdAt) : today;
  const pending = approvals.filter(({ status }) => status === "pending");

  return {
    now: clock.now().toISOString(),
    today,
    moving: withStatus(MOVING).map((run) => runLine(run, calls)),
    needsYou: withStatus(STUCK)
      .sort((a, b) => STUCK.indexOf(a.status) - STUCK.indexOf(b.status) || a.updatedAt.localeCompare(b.updatedAt))
      .map((run) => runLine(run, calls)),
    totals: {
      runs: runs.length,
      completed: count(runs, ["completed"]),
      moving: count(runs, MOVING),
      stuck: count(runs, STUCK),
      ended: count(runs, ["rejected", "canceled"]),
    },
    waitingCents: pending.reduce((sum, { action }) => sum + Number(action.args.amountCents), 0),
    spentTodayDollars: dollarsOf(calls.filter(({ at }) => officeDay(at) === today)),
    spentDollars: dollarsOf(calls),
    /** By the day a run started and the state it is in now. The four numbers add up to `started`. */
    days: daysBetween(firstDay, today).map((day) => {
      const started = startedOn(day);
      return {
        day,
        started: started.length,
        completed: count(started, ["completed"]),
        moving: count(started, MOVING),
        stuck: count(started, STUCK),
        ended: count(started, ["rejected", "canceled"]),
      };
    }),
  };
}
