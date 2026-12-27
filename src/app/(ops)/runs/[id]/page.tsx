import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Decide } from "@/components/Decide";
import { Finding } from "@/components/runs/Finding";
import { RunRail, type Stop } from "@/components/runs/RunRail";
import { StepFacts } from "@/components/runs/StepFacts";
import { officeDay } from "@/lib/clock";
import { formatDollars } from "@/lib/format";
import { Refusal } from "@/lib/refusal";
import { eventSentence, formatCost, formatTime, formatWhen, STATUS_WORDS, STUCK } from "@/lib/words";
import { currentPerson, headlineOf, platform, runDetail } from "@/server";
import type { RunDetail } from "@/server/views/runs";
import "./run.css";

/** What did the AI read, what did it make of it, and what is left for a person? */
export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, person, opened] = await Promise.all([params, currentPerson(), platform()]);
  const run = await runDetail(opened, person, id).catch((error) => {
    if (error instanceof Refusal) notFound();
    throw error;
  });
  const today = officeDay(opened.deps.clock.now());
  const request = run.approvals.find(({ status }) => status === "pending") ?? null;
  // A run that only waits for its turn asks nothing of anybody. Stopping it stays one press away.
  const canOnlyStop = !request && run.actions.length === 1 && run.actions[0] === "cancel";
  const events = run.events.filter(({ type }) => type !== "step_completed" && type !== "step_failed").toReversed();
  const steps = stopsOf(run);
  // Opens on the step that waits for somebody. A finished run opens on what Claude made of it.
  const main = steps.find(({ state }) => state === "waiting" || state === "failed" || state === "current") ?? steps.findLast(({ kind }) => kind === "ai") ?? steps.at(-1)!;
  const decide = <Decide key={run.status} runId={run.id} actions={run.actions} approval={request} mostPayableCents={run.result?.mostPayableCents ?? null} />;

  const work = (
    <section className="card run-work">
      {run.result && !run.result.notice && <div className="run-ahead"><p className="answer">{run.purpose}</p><p>Claim <span className="claim">{run.claimId}</span> is not read yet.</p></div>}
      {run.result ? <Finding {...run.result} /> : <p>Your role does not see customer data. The steps and the history are open to you.</p>}
      {run.result?.payment && <p className="run-paid">{formatDollars(run.result.payment.amountCents)} paid</p>}
      {canOnlyStop ? <details className="run-stop"><summary>Stop this run</summary>{decide}</details> : (run.actions.length > 0 || request) && decide}
    </section>
  );

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link className="back" href="/runs"><ArrowLeft /> All runs</Link>
          <h1>{STUCK.includes(run.status) ? headlineOf(run) : (run.outcome ?? STATUS_WORDS[run.status])}</h1>
          <p>{run.workflowTitle}, {run.result?.customerName && `${run.result.customerName}, `}<span className="claim">{run.claimId}</span></p>
        </div>
      </header>

      <RunRail
        key={`${main.id} ${run.status}`}
        stops={steps.map(({ id, title, kind, state, ...step }) => ({ id, title, kind, state, note: noteOf({ state, ...step }) }))}
        firstOpen={main.id}
        panels={Object.fromEntries(steps.map((step) => [step.id, step === main ? work : <StepFacts key={step.id} run={run} step={step} today={today}>{step.kind === "ai" && step.state === "done" && run.result && <Finding {...run.result} />}</StepFacts>]))}
      />

      <details className="run-history">
        <summary>History, {events.length} {events.length === 1 ? "entry" : "entries"}</summary>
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
  );
}

type RunStep = Omit<RunDetail["steps"][number], "state"> & { state: Stop["state"] };

/** The stops on this run's way. While several ends are still possible, none of them is shown. */
function stopsOf({ steps }: RunDetail) {
  const way = steps.filter((step): step is RunStep => step.state !== "skipped");
  const possibleEnds = way.filter(({ kind, state }) => kind === "end" && state === "ahead").length;
  return way.filter(({ kind, state }) => !(kind === "end" && state === "ahead" && possibleEnds > 1));
}

/** A wait, a failure or a choice. A step that simply worked shows when. */
function noteOf({ state, attempts, branchTaken, finishedAt }: Pick<RunStep, "state" | "attempts" | "branchTaken" | "finishedAt">) {
  if (state === "failed") return `Failed ${attempts === 1 ? "once" : `${attempts} times`}`;
  if (state === "waiting") return "Waits for a person";
  if (state === "current") return attempts > 0 ? "Will try again" : "Next";
  return branchTaken ?? (finishedAt && formatTime(finishedAt));
}
