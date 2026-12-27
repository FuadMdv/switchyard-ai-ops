import { X } from "lucide-react";
import Link from "next/link";
import { dayName } from "@/components/DayColumns";
import { formatMinutes, formatTook } from "@/lib/words";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";
import { ProcessIcon } from "../ProcessIcon";

type RunTableProps = { home: Home; day: string | null; openRunId?: string; onPayment: (runId: string) => void; onClear: () => void };

/** The open runs, people first. With a day picked in the chart, the runs of that day. A payment opens in the card beside it. */
export function RunTable({ home: { runs, waiting, payments, today }, day, openRunId, onPayment, onClear }: RunTableProps) {
  const listed = day ? runs.filter((run) => run.day === day) : [...waiting, ...runs.filter(({ how }) => how === "moving")];
  const minutesLeft = (runId: string) => payments.find((payment) => payment.runId === runId)?.minutesLeft;
  return (
    <section className="card run-table">
      <header>
        <h2>{day ? dayName(day, today) : "Open runs"} <span>{listed.length}</span></h2>
        {day && <button className="btn" onClick={onClear}>Open runs <X /></button>}
      </header>
      <ul>
        {listed.map((run) => {
          const minutes = minutesLeft(run.id);
          const row = <Row run={run} time={minutes == null ? formatTook(run.tookMs) : `${formatMinutes(minutes)} left`} />;
          return (
            <li key={run.id}>
              {minutes == null
                ? <Link href={`/runs/${run.id}`}>{row}</Link>
                : <button aria-pressed={run.id === openRunId} onClick={() => onPayment(run.id)}>{row}</button>}
            </li>
          );
        })}
      </ul>
      {listed.length === 0 && <p>{day ? "No run started on this day." : "Nothing is open right now."}</p>}
    </section>
  );
}

/** One dash for every step of the run, orange up to where it stands. */
function Row({ run: { result, claimId, workflowId, workflowTitle, marks, waits }, time }: { run: BoardRun; time: string }) {
  const done = marks.filter(({ state }) => state === "done").length;
  return (
    <>
      <i><ProcessIcon id={workflowId} /></i>
      {/* A policy number such as HO-70999 stays on one line. */}
      <span><b>{result.replaceAll("-", "\u2011")}</b><small>{claimId}, {workflowTitle.toLowerCase()}</small></span>
      <span className="run-steps" role="img" aria-label={`${done} of ${marks.length} steps done`}>{marks.map(({ state }, i) => <i key={i} data-state={state} />)}</span>
      <time data-waits={waits || undefined}>{time}</time>
    </>
  );
}
