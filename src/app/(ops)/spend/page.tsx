import { ProcessIcon } from "@/components/ProcessIcon";
import { SpendShares } from "@/components/spend/SpendShares";
import { formatCost, formatDay, modelName } from "@/lib/words";
import { platform, spendView } from "@/server";
import "./spend.css";

/** What do the models cost, and where does it go? */
export default async function SpendPage() {
  const spend = await spendView(await platform());
  const byCost = <Group extends { dollars: number }>(groups: Group[]) => groups.filter(({ dollars }) => dollars > 0).sort((a, b) => b.dollars - a.dollars);
  const noon = (day: string) => `${day}T12:00:00Z`;
  const views = [
    {
      id: "process",
      label: "By process",
      groups: byCost(spend.byWorkflow).map(({ workflowId, title, dollars, refusedDollars }) => {
        const { spentTodayDollars, limitDollars } = spend.budgets.find((budget) => budget.workflowId === workflowId)!;
        return { id: workflowId, icon: <ProcessIcon id={workflowId} />, title, dollars, refusedDollars, note: `${formatCost(spentTodayDollars)} today, limit ${formatCost(limitDollars)}` };
      }),
    },
    { id: "model", label: "By model", groups: byCost(spend.byModel).map(({ model, calls, dollars, refusedDollars }) => ({ id: model, title: modelName(model), note: `${calls} calls`, dollars, refusedDollars })) },
    { id: "day", label: "By day", groups: spend.days.filter(({ totalDollars }) => totalDollars > 0).map(({ day, totalDollars, refusedDollars }) => ({ id: day, title: formatDay(noon(day)), dollars: totalDollars, refusedDollars })).reverse() },
  ];

  return (
    <div className="page">
      <header className="page-head"><h1>{formatCost(spend.totalDollars)} on models in two weeks</h1></header>
      <SpendShares views={views} totalDollars={spend.totalDollars} />
      <details className="spend-note">
        <summary>How this is counted</summary>
        <p>{formatCost(spend.refusedDollars)} went to answers our checks refused. Prompt tests are not in it, they cost {formatCost(spend.evalDollars)} more. Answers are recorded for this example, so token counts are estimates. Prices checked {formatDay(noon(spend.prices.checkedOn))}.</p>
      </details>
    </div>
  );
}
