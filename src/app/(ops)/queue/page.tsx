import { CircleX, RotateCw } from "lucide-react";
import Link from "next/link";
import { WorkButton } from "@/components/WorkButton";
import { capitalize, countWord, formatDay, formatTime, plainError } from "@/lib/words";
import { currentPerson, platform, queueView } from "@/server";
import { hasRole } from "@/server/access";
import "./queue.css";

const RETRIED_ROWS = 4;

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

      <div className="queue">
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
          {next.length === 0 && <li className="departures-none">New claims and approved payments bring the next steps.</li>}
        </ol>
        {dead.length > 0 && (
          <section className="gave-up">
            <h2><CircleX /> Gave up</h2>
            <ul>
              {dead.map((line) => (
                <li key={line.id}><Link href={`/runs/${line.runId}`}><b>{plainError(line.lastError ?? line.stepTitle)}</b><small>{line.claimId}, {line.attempt === 1 ? "one try" : `${line.attempt} tries`}</small></Link></li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="tries">
        <h2><RotateCw /> {totals.firstTry} of {totals.steps} steps worked on the first try</h2>
        <ul>
          {retried.slice(0, RETRIED_ROWS).map((line) => (
            <li key={line.id}>
              <Link href={`/runs/${line.runId}`}>
                <span>{line.stepTitle}</span>
                <small>{line.claimId}, {formatDay(line.createdAt)}</small>
                <span>{line.status === "dead" ? `Gave up after ${line.attempt} tries` : `Worked on try ${line.attempt}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
