import { Check, X } from "lucide-react";
import Link from "next/link";
import { ProcessIcon } from "@/components/ProcessIcon";
import { WorkButton } from "@/components/WorkButton";
import { capitalize, countWord, formatDay, formatTime, plainError } from "@/lib/words";
import { currentPerson, platform, queueView } from "@/server";
import { hasRole } from "@/server/access";
import type { Queue } from "@/server/views/queue";
import "./queue.css";

const RETRIED_ROWS = 5;

/** What runs next, and what gave up? */
export default async function QueuePage() {
  const [person, queue] = await Promise.all([currentPerson(), platform().then(queueView)]);
  const { now, leased, due, scheduled, dead, retried, totals } = queue;
  const next = [...leased, ...due, ...scheduled];
  return (
    <div className="page">
      <header className="page-head">
        <h1>{next.length === 0 ? "The queue is empty" : capitalize(`${countWord(next.length)} ${next.length === 1 ? "step" : "steps"} in line`)}</h1>
        {hasRole(person, "operator") && <WorkButton hasWork={due.length > 0} />}
      </header>

      {next.length > 0 && (
        <ol className="card departures">
          {next.map((line) => (
            <li key={line.id}>
              <Link href={`/runs/${line.runId}`}>
                <time>{line.runAfter > now ? formatTime(line.runAfter) : "Now"}</time>
                <span>
                  <b>{line.stepTitle}</b>
                  <small>{line.workflowTitle}, {line.claimId}</small>
                  {line.lastError && <small>Try {line.attempt + 1} of {line.maxAttempts}. {plainError(line.lastError)}</small>}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {dead.length > 0 && (
        <section className="tries">
          <h2>{capitalize(countWord(dead.length))} gave up and {dead.length === 1 ? "waits" : "wait"} for a person</h2>
          <ul className="gave-up">{dead.map((line) => <Tries key={line.id} line={line} />)}</ul>
        </section>
      )}
      <section className="tries">
        <h2>{totals.firstTry} of {totals.steps} steps worked on the first try, these needed more</h2>
        <ul className="again">
          {retried.slice(0, RETRIED_ROWS).map((line) => (
            <li key={line.id}>
              <Link href={`/runs/${line.runId}`}>
                <ProcessIcon id={line.workflowId} />
                <b>{line.stepTitle}</b>
                <span>{plainError(line.failures.at(-1)?.error ?? line.lastError ?? "")}</span>
                <small>{line.claimId}, {formatDay(line.createdAt)}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** One step, try by try, until it worked or gave up. */
function Tries({ line }: { line: Queue["dead"][number] }) {
  // The same failure again and again is told once.
  const failures = [...Map.groupBy(line.failures, ({ error }) => error)].map(([error, same]) => ({ error, at: same.at(-1)!.at, times: same.length }));
  return (
    <li>
      <Link className="card" href={`/runs/${line.runId}`}>
        <b><ProcessIcon id={line.workflowId} /> {line.stepTitle}</b>
        <small>{line.claimId}, {formatDay(line.createdAt)}</small>
        <ol>
          {failures.map(({ at, error, times }) => <li key={at}><X /><span>{plainError(error)}{times > 1 && <b>, {times} times</b>}</span><time>{formatTime(at)}</time></li>)}
          {line.status === "done" && line.finishedAt && <li data-worked><Check /><span>Worked</span><time>{formatTime(line.finishedAt)}</time></li>}
        </ol>
      </Link>
    </li>
  );
}
