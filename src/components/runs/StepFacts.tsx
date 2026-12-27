import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { formatCost, formatWhen, modelName, plainError } from "@/lib/words";
import type { RunDetail } from "@/server/views/runs";
import { callFacts } from "../tools/call-facts";

type Step = RunDetail["steps"][number];
const DOES = { ai: "Claude does this step", tool: "A tool does this step", condition: "Our own code decides here", approval: "A person decides here", end: "The run ends here" };

/** What one step was given, what came back, and how many tries it took. */
export function StepFacts({ run, step, today, children }: { run: RunDetail; step: Step; today: string; children?: ReactNode }) {
  const events = run.events.filter(({ stepId }) => stepId === step.id);
  const call = events.findLast(({ type, data }) => type === "tool_called" && "output" in data);
  const facts = call && step.tool ? callFacts(step.tool, call.data) : null;
  const failures = events.filter(({ data }) => typeof data.error === "string" && data.error);
  const model = run.modelCalls.find(({ stepId }) => stepId === step.id);
  const line = [
    DOES[step.kind],
    step.finishedAt && `Done ${formatWhen(step.finishedAt, today)}`,
    model && `${modelName(model.model)}, ${formatCost(step.costDollars)}`,
    step.attempts > 1 && `${step.attempts} tries`,
  ].filter(Boolean);

  return (
    <section className="card step-open">
      <header><h2>{step.title}</h2><p>{line.join(". ")}</p></header>
      {children}
      {facts && (
        <div className="exchange">
          <Facts title="Given" facts={facts.given} /><ArrowRight /><Facts title="Came back" facts={facts.returned} />
        </div>
      )}
      {step.branchTaken && <p className="answer">{step.branchTaken}</p>}
      {failures.length > 0 && (
        <ul className="step-failures">
          {failures.map(({ sequence, at, data }) => <li key={sequence}><time>{formatWhen(at, today)}</time>{plainError(String(data.error))}</li>)}
        </ul>
      )}
      {step.state === "ahead" && <p className="step-ahead">The run has not come this far.</p>}
    </section>
  );
}

function Facts({ title, facts }: { title: string; facts: { label: string; value: string }[] }) {
  return <dl><dt>{title}</dt>{facts.map(({ label, value }) => <dd key={label}><small>{label}</small>{value}</dd>)}</dl>;
}
