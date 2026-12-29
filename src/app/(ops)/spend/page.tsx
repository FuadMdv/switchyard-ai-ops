import { Ban, Cpu, FlaskConical, Wallet } from "lucide-react";
import { Figure, Figures } from "@/components/Figures";
import { ProcessIcon } from "@/components/ProcessIcon";
import { SpendColumns } from "@/components/spend/SpendColumns";
import { formatCost, formatDay, modelName } from "@/lib/words";
import { currentPerson, platform, spendView } from "@/server";
import "./spend.css";

/** What do the models cost, and where does it go? */
export default async function SpendPage() {
  const [opened] = await Promise.all([platform(), currentPerson()]);
  const spend = await spendView(opened);
  const byCost = <Group extends { dollars: number }>(groups: Group[]) => groups.filter(({ dollars }) => dollars > 0).sort((a, b) => b.dollars - a.dollars);
  const noon = (day: string) => `${day}T12:00:00Z`;
  const views = [
    {
      id: "process",
      label: "By process",
      groups: byCost(spend.byWorkflow).map(({ workflowId, title }) => {
        const { spentTodayDollars, limitDollars } = spend.budgets.find((budget) => budget.workflowId === workflowId)!;
        return { id: workflowId, icon: <ProcessIcon id={workflowId} />, title, note: `${formatCost(spentTodayDollars)} today, limit ${formatCost(limitDollars)}` };
      }),
    },
    { id: "model", label: "By model", groups: byCost(spend.byModel).map(({ model, calls }) => ({ id: model, icon: <Cpu />, title: modelName(model), note: `${calls} calls` })) },
  ];
  const days = spend.days
    .filter(({ totalDollars }) => totalDollars > 0)
    .map(({ day, byWorkflow, byModel }) => ({ id: day, label: day === spend.today ? "Today" : formatDay(noon(day)), dollarsOf: { ...byWorkflow, ...byModel } }));

  const count = spend.byModel.reduce((sum, { calls }) => sum + calls, 0);

  return (
    <div className="page">
      <header className="page-head"><h1>{formatCost(spend.totalDollars)} on models in two weeks</h1></header>
      <SpendColumns views={views} days={days}>
        <Figures>
          <Figure icon={<Wallet />} name="Two weeks" value={formatCost(spend.totalDollars)} note={`${count} answers`} />
          <Figure icon={<Ban />} name="Refused answers" value={formatCost(spend.refusedDollars)} note="paid, not used" />
          <Figure icon={<FlaskConical />} name="Prompt tests" value={formatCost(spend.evalDollars)} note="on top" />
        </Figures>
      </SpendColumns>
      <details className="spend-note">
        <summary>How this is counted</summary>
        <p>Refused answers are part of the total, prompt tests are not. Answers are recorded for this example, so token counts are estimates. Prices checked {formatDay(noon(spend.prices.checkedOn))}.</p>
      </details>
    </div>
  );
}
