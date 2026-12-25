import Link from "next/link";
import { StepTable } from "@/components/processes/StepTable";
import { ProcessIcon } from "@/components/ProcessIcon";
import { formatDollars } from "@/lib/format";
import { formatCost } from "@/lib/words";
import { platform, toolsView, workflowsView } from "@/server";
import "./processes.css";

/** Who does each step, and where does the way split? */
export default async function ProcessesPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [{ id }, opened] = await Promise.all([searchParams, platform()]);
  const [{ workflows, paymentLimitCents }, tools] = await Promise.all([workflowsView(opened), toolsView(opened)]);
  const process = workflows.find((item) => item.id === id) ?? workflows.find((item) => item.id === "estimate-review")!;
  const pays = process.steps.some(({ kind }) => kind === "approval");
  return (
    <div className="page">
      <header className="page-head"><h1>{process.title}</h1></header>
      <nav className="tabs" aria-label="Processes">
        {workflows.map((item) => <Link key={item.id} href={`/processes?id=${item.id}`} aria-current={item === process || undefined}><ProcessIcon id={item.id} /> {item.title}</Link>)}
      </nav>
      <section className="card process-steps"><StepTable steps={process.steps} /></section>
      <div className="process-below">
        <p>{process.purpose}</p>
        <dl>
          {pays && <div><dt>Pays alone up to</dt><dd>{formatDollars(paymentLimitCents)}</dd></div>}
          <div><dt>Model limit a day</dt><dd>{formatCost(process.dailyBudgetDollars)}</dd></div>
          <div><dt>Tries for a step</dt><dd>{process.maxAttempts}</dd></div>
          <div><dt>Finished runs</dt><dd>{process.finished} of {process.runs}</dd></div>
        </dl>
        <details>
          <summary>Tools it may use, {process.allowedTools.length}</summary>
          <p>{process.allowedTools.map((name) => tools.find((tool) => tool.name === name)?.title ?? name).join(", ")}</p>
        </details>
      </div>
    </div>
  );
}
