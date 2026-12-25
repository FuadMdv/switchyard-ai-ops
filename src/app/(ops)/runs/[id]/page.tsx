import { ArrowLeft, Check, Circle, CircleAlert, LoaderCircle, UserCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Decide } from "@/components/Decide";
import { Finding } from "@/components/runs/Finding";
import { officeDay } from "@/lib/clock";
import { formatDollars } from "@/lib/format";
import { Refusal } from "@/lib/refusal";
import { eventSentence, formatCost, formatWhen, STATUS_WORDS, STUCK } from "@/lib/words";
import { currentPerson, headlineOf, platform, runDetail } from "@/server";
import type { RunDetail } from "@/server/views/runs";
import "./run.css";

const STATE_ICONS = { done: <Check />, current: <LoaderCircle />, waiting: <UserCheck />, failed: <CircleAlert />, ahead: <Circle />, skipped: null };

/** What did the AI read, what did it make of it, and what is left for a person? */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, person, opened] = await Promise.all([params, currentPerson(), platform()]);
  const run = await runDetail(opened, person, id).catch((error) => {
    if (error instanceof Refusal) notFound();
    throw error;
  });
  const today = officeDay(opened.deps.clock.now());
  const request = run.approvals.find(({ status }) => status === "pending") ?? null;
  const events = run.events.filter(({ type }) => type !== "step_completed" && type !== "step_failed").toReversed();

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link className="back" href="/runs"><ArrowLeft /> All runs</Link>
          <h1>{STUCK.includes(run.status) ? headlineOf(run) : (run.outcome ?? STATUS_WORDS[run.status])}</h1>
          <p>{run.workflowTitle}, {run.result?.customerName && `${run.result.customerName}, `}<span className="claim">{run.claimId}</span></p>
        </div>
      </header>

      <div className="run">
        <ol className="way" aria-label="Steps">
          {run.steps.filter(({ state }) => state !== "skipped").map((step) => (
            <li key={step.id} data-state={step.state}>
              {STATE_ICONS[step.state]}<span>{step.title}</span>
              {noteOf(step) && <small>{noteOf(step)}</small>}
            </li>
          ))}
        </ol>
        <div>
          <section className="card run-work">
            {run.result ? <Finding {...run.result} /> : <p>Your role does not see customer data. The steps and the history are open to you.</p>}
            {run.result?.payment && <p className="run-paid">{formatDollars(run.result.payment.amountCents)} paid</p>}
            {(run.actions.length > 0 || request) && <Decide key={run.status} runId={run.id} actions={run.actions} approval={request} mostPayableCents={run.result?.mostPayableCents ?? null} />}
          </section>
          <details className="run-history">
            <summary>History, {events.length} entries</summary>
            <ol>
              {events.map((event) => (
                <li key={event.sequence}>
                  <time>{formatWhen(event.at, today)}</time>
                  <p>{eventSentence(event.type, event.data)}<small>{[event.stepTitle, event.actor].filter(Boolean).join(", ")}</small></p>
                </li>
              ))}
            </ol>
            <p>Started by {run.startedBy === "system" ? "an incoming claim" : run.startedBy}. The models cost {formatCost(run.costDollars)}.</p>
          </details>
        </div>
      </div>
    </div>
  );
}

/** Only what is not plain from the line itself: a wait, a failure, a choice or a second attempt. */
function noteOf({ state, attempts, branchTaken }: RunDetail["steps"][number]) {
  if (state === "failed") return `Failed ${attempts === 1 ? "once" : `${attempts} times`}`;
  if (state === "waiting") return "Waits for a person";
  if (state === "current") return attempts > 0 ? "Will try again" : "Next";
  return branchTaken ?? (state === "done" && attempts > 1 ? `Done on attempt ${attempts}` : null);
}
