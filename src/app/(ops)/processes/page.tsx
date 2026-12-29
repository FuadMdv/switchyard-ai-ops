import { Banknote, CircleCheckBig, RotateCcw, Wallet } from "lucide-react";
import Link from "next/link";
import { Figure, Figures } from "@/components/Figures";
import { StepTrack } from "@/components/processes/StepTrack";
import { ProcessIcon } from "@/components/ProcessIcon";
import { formatDollars } from "@/lib/format";
import { formatCost } from "@/lib/words";
import { currentPerson, platform, toolsView, workflowsView } from "@/server";
import "./processes.css";

/** Who does each step, and where does the way split? */
export default async function ProcessesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, opened] = await Promise.all([searchParams, platform(), currentPerson()]);
  const [{ workflows, paymentLimitCents }, tools] = await Promise.all([workflowsView(opened), toolsView(opened)]);
  const process = workflows.find((item) => item.id === id) ?? workflows.find((item) => item.id === "estimate-review")!;
  const pays = process.steps.some(({ kind }) => kind === "approval");
  return (
    <div className="page">
      <header className="page-head"><div><h1>{process.title}</h1><p>{process.purpose}</p></div></header>
      <nav className="tabs" aria-label="Processes">
        {workflows.map((item) => <Link key={item.id} href={`/processes?id=${item.id}`} aria-current={item === process || undefined}><ProcessIcon id={item.id} /> {item.title}</Link>)}
      </nav>
      <Figures>
        <Figure icon={<CircleCheckBig />} name="Finished runs" value={process.finished} note={`of ${process.runs}`} />
        {pays && <Figure icon={<Banknote />} name="Pays alone up to" value={formatDollars(paymentLimitCents)} note="then asks" />}
        <Figure icon={<Wallet />} name="Model limit" value={formatCost(process.dailyBudgetDollars)} note="a day" />
        <Figure icon={<RotateCcw />} name="Tries" value={process.maxAttempts} note="for a step" />
      </Figures>
      <StepTrack steps={process.steps} />
      <p className="process-tools">May use {process.allowedTools.map((name) => tools.find((tool) => tool.name === name)?.title ?? name).join(", ").toLowerCase()}</p>
    </div>
  );
}
