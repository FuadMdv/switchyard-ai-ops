import Link from "next/link";
import { formatMinutes, formatTook } from "@/lib/words";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";
import { ProcessIcon } from "../ProcessIcon";

type RunColumnsProps = { home: Home; openRunId?: string; onPayment: (runId: string) => void };

/** The open runs in the order they need somebody: payments to approve, runs that stopped, runs Claude still works on. */
export function RunColumns({ home: { runs, waiting, payments }, openRunId, onPayment }: RunColumnsProps) {
  const minutesLeft = (runId: string) => payments.find((payment) => payment.runId === runId)?.minutesLeft;
  const isPayment = ({ id }: BoardRun) => minutesLeft(id) != null;
  const columns = [
    { title: "To approve", runs: waiting.filter(isPayment) },
    { title: "Stopped", runs: waiting.filter((run) => !isPayment(run)) },
    { title: "Claude works", runs: runs.filter(({ how }) => how === "moving") },
  ];
  return (
    <div className="open-runs">
      {columns.map(({ title, runs: listed }) => (
        <section key={title} aria-label={title}>
          <h2>{title} <span>{listed.length}</span></h2>
          {listed.length === 0 && <p>Nothing here now</p>}
          {listed.map((run) => {
            const minutes = minutesLeft(run.id);
            const content = <RunCard run={run} time={minutes == null ? formatTook(run.tookMs) : `${formatMinutes(minutes)} left`} />;
            return minutes == null
              ? <Link key={run.id} href={`/runs/${run.id}`}>{content}</Link>
              : <button key={run.id} aria-pressed={run.id === openRunId} onClick={() => onPayment(run.id)}>{content}</button>;
          })}
        </section>
      ))}
    </div>
  );
}

/** One dash for every step of the run, orange up to where it stands. */
function RunCard({ run: { result, claimId, workflowId, marks }, time }: { run: BoardRun; time: string }) {
  const done = marks.filter(({ state }) => state === "done").length;
  return (
    <>
      {/* A policy number such as HO-70999 stays on one line. */}
      <b>{result.replaceAll("-", "\u2011")}</b>
      <span className="run-claim"><span><ProcessIcon id={workflowId} />{claimId}</span> <time>{time}</time></span>
      <span className="run-steps" role="img" aria-label={`${done} of ${marks.length} steps done`}>{marks.map(({ state }, i) => <i key={i} data-state={state} />)}</span>
    </>
  );
}
