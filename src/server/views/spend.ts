import { daysBetween, officeDay } from "@/lib/clock";
import { priceListOn, toDollars } from "@/lib/pricing";
import { MODEL_IDS, PROMPT_IDS, WORKFLOW_IDS, type ModelCall } from "@/lib/types";
import { currentWorkflow } from "@/workflows";
import type { Platform } from "../platform";
import { dollarsOf } from "./shared";

const refusedIn = (calls: ModelCall[]) => dollarsOf(calls.filter(({ accepted }) => !accepted));

export async function spendView({ deps: { store, clock } }: Platform) {
  const [calls, evalRuns, runs, events] = await Promise.all([store.modelCalls(), store.evalRuns(), store.runs(), store.events()]);
  const today = officeDay(clock.now());
  const firstDay = runs.length ? officeDay(runs[0].createdAt) : today;
  const onDay = (day: string) => calls.filter(({ at }) => officeDay(at) === day);
  const { appliesFrom, checkedOn, source, models } = priceListOn(today);
  const perMillion = (nanosPerToken: number) => toDollars(nanosPerToken * 1_000_000);

  return {
    today,
    totalDollars: dollarsOf(calls),
    /** Paid for answers that were then refused by our checks. */
    refusedDollars: refusedIn(calls),
    /** Evals are counted apart from runs, and have no budget. */
    evalDollars: dollarsOf(evalRuns.flatMap(({ results }) => results)),
    budgets: WORKFLOW_IDS.map((workflowId) => {
      const { title, dailyBudgetNanos } = currentWorkflow(workflowId);
      return {
        workflowId,
        title,
        limitDollars: toDollars(dailyBudgetNanos),
        spentTodayDollars: dollarsOf(onDay(today).filter((call) => call.workflowId === workflowId)),
        heldRuns: runs.filter((run) => run.workflowId === workflowId && run.status === "budget_hold").map(({ id }) => id),
      };
    }),
    /** Every time a run was stopped before a call that could have gone over. */
    stops: events
      .filter(({ type }) => type === "budget_blocked")
      .map(({ runId, at, data }) => ({ runId, at, limitDollars: Number(data.limitDollars), callCouldCostDollars: Number(data.callCouldCostDollars) })),
    days: daysBetween(firstDay, today).map((day) => ({
      day,
      totalDollars: dollarsOf(onDay(day)),
      refusedDollars: refusedIn(onDay(day)),
      byWorkflow: Object.fromEntries(WORKFLOW_IDS.map((id) => [id, dollarsOf(onDay(day).filter(({ workflowId }) => workflowId === id))])),
      byModel: Object.fromEntries(MODEL_IDS.map((id) => [id, dollarsOf(onDay(day).filter(({ model }) => model === id))])),
    })),
    byWorkflow: WORKFLOW_IDS.map((workflowId) => {
      const used = calls.filter((call) => call.workflowId === workflowId);
      return {
        workflowId,
        title: currentWorkflow(workflowId).title,
        runs: runs.filter((run) => run.workflowId === workflowId).length,
        dollars: dollarsOf(used),
        refusedDollars: refusedIn(used),
      };
    }),
    byModel: MODEL_IDS.map((model) => {
      const used = calls.filter((call) => call.model === model);
      return {
        model,
        refusedDollars: refusedIn(used),
        calls: used.length,
        inputTokens: used.reduce((sum, { usage }) => sum + usage.inputTokens, 0),
        outputTokens: used.reduce((sum, { usage }) => sum + usage.outputTokens, 0),
        dollars: dollarsOf(used),
      };
    }),
    byPrompt: PROMPT_IDS.map((promptId) => {
      const used = calls.filter((call) => call.promptId === promptId);
      return { promptId, calls: used.length, dollars: dollarsOf(used) };
    }),
    prices: {
      appliesFrom,
      checkedOn,
      source,
      perMillionTokens: MODEL_IDS.map((model) => {
        const { rates, long } = models[model];
        const inDollars = ({ input, cacheWrite, cacheRead, output }: typeof rates) => ({
          input: perMillion(input),
          cacheWrite: perMillion(cacheWrite),
          cacheRead: perMillion(cacheRead),
          output: perMillion(output),
        });
        return { model, ...inDollars(rates), long: long ? { overInputTokens: long.overInputTokens, ...inDollars(long.rates) } : null };
      }),
    },
  };
}
export type Spend = Awaited<ReturnType<typeof spendView>>;
