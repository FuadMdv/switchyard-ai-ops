import { CircleCheckBig, ListOrdered, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Figure, Figures, percentOf } from "@/components/Figures";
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

      <div className="board">
        <div className="board-work">
          <Figures>
            <Figure icon={<ListOrdered />} name="In line" value={next.length} note={`${due.length} due now`} />
            <Figure icon={<TriangleAlert />} name="Gave up" value={dead.length} note="wait for a person" />
            <Figure icon={<CircleCheckBig />} name="Worked at once" value={percentOf(totals.firstTry, totals.steps)} note={`${totals.firstTry} of ${totals.steps}`} />
          </Figures>
          <section className="card rows queue-next">
            <header><h2>Next in line <span>{next.length}</span></h2></header>
            <ol>{next.map((line) => <li key={line.id}><Line line={line} note={line.lastError && `Try ${line.attempt + 1} of ${line.maxAttempts}. ${plainError(line.lastError)}`} time={line.runAfter > now ? formatTime(line.runAfter) : "Now"} /></li>)}</ol>
            {next.length === 0 && <p>Nothing waits for its turn.</p>}
          </section>
          <section className="card rows">
            <header><h2>Needed more than one try <span>{retried.length}</span></h2></header>
            <ul>{retried.slice(0, RETRIED_ROWS).map((line) => <li key={line.id}><Line line={line} note={plainError(line.failures.at(-1)?.error ?? line.lastError ?? "")} time={formatDay(line.createdAt)} /></li>)}</ul>
          </section>
        </div>
        <div className="board-side">
          <section className="card panel">
            <header><h2><TriangleAlert /> {dead.length ? "Gave up, waits for a person" : "Nothing gave up"}</h2></header>
            {dead.map((line) => <GaveUp key={line.id} line={line} />)}
          </section>
        </div>
      </div>
    </div>
  );
}

/** A step in the queue, with what went wrong before. */
function Line({ line: { runId, workflowId, workflowTitle, claimId, stepTitle }, note, time }: { line: Queue["due"][number]; note: string | null; time: string }) {
  return (
    <Link href={`/runs/${runId}`}>
      <i><ProcessIcon id={workflowId} /></i>
      <span><b>{stepTitle}</b><small>{claimId}, {note || workflowTitle.toLowerCase()}</small></span>
      <span className="rows-end">{time}</span>
    </Link>
  );
}

/** One step that ran out of tries, and each failure on the way. */
function GaveUp({ line: { runId, claimId, stepTitle, createdAt, failures } }: { line: Queue["dead"][number] }) {
  // The same failure again and again is told once.
  const kinds = [...Map.groupBy(failures, ({ error }) => error)].map(([error, same]) => ({ error, at: same.at(-1)!.at, times: same.length }));
  return (
    <Link className="slab gave-up" href={`/runs/${runId}`}>
      <p><b>{claimId}</b> <span>{formatDay(createdAt)}</span></p>
      <strong>{stepTitle}</strong>
      {kinds.map(({ error, at, times }) => <p key={at}><em>{plainError(error)}{times > 1 && `, ${times} times`}</em> <span>{formatTime(at)}</span></p>)}
    </Link>
  );
}
