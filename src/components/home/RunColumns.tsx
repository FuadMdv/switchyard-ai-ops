import { CircleCheck, Hand, ScanText } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDay, formatMinutes, formatTime, formatTook } from "@/lib/words";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";
import { ProcessIcon } from "../ProcessIcon";
import { ClaimPhoto } from "./ClaimPhoto";

const FINISHED_SHOWN = 5;

type RunColumnsProps = { home: Home; openRunId?: string; onPayment: (runId: string) => void };

/** Where every run is now: Claude has it, a person has it, or it is over. A payment opens in the card next to the columns. */
export function RunColumns({ home: { today, runs, waiting, payments, totals, showsPhotos }, openRunId, onPayment }: RunColumnsProps) {
  const working = runs.filter(({ how }) => how === "moving");
  const finished = runs.filter(({ how }) => how === "alone");
  const timeLeft = (runId: string) => payments.find((payment) => payment.runId === runId)?.minutesLeft;

  return (
    <div className="run-columns">
      <Column icon={<ScanText />} title="Claude is working" count={working.length}>
        {working.map((run) => <Card key={run.id} run={run} time={formatTook(run.tookMs)} hasPhoto={showsPhotos} />)}
      </Column>
      <Column icon={<Hand />} title="Waiting for a person" count={waiting.length} isWaiting>
        {waiting.map((run) => {
          const minutes = timeLeft(run.id);
          return minutes == null
            ? <Card key={run.id} run={run} time={formatTook(run.tookMs)} />
            : <Card key={run.id} run={run} time={`${formatMinutes(minutes)} left`} isOpen={run.id === openRunId} onOpen={() => onPayment(run.id)} />;
        })}
      </Column>
      <Column icon={<CircleCheck />} title="Finished alone" count={totals.alone}>
        {finished.slice(0, FINISHED_SHOWN).map((run) => <Card key={run.id} run={run} time={run.day === today ? formatTime(run.updatedAt) : formatDay(run.updatedAt)} />)}
      </Column>
    </div>
  );
}

type ColumnProps = { icon: ReactNode; title: string; count: number; isWaiting?: boolean; children: ReactNode };

function Column({ icon, title, count, isWaiting, children }: ColumnProps) {
  return (
    <section className="run-column" data-waiting={isWaiting || undefined}>
      <h2>{icon} {title} <span>{count}</span></h2>
      <ul>{children}</ul>
      {count === 0 && <p>Nothing here now</p>}
    </section>
  );
}

type CardProps = { run: BoardRun; time: string; hasPhoto?: boolean; isOpen?: boolean; onOpen?: () => void };

function Card({ run, time, hasPhoto, isOpen, onOpen }: CardProps) {
  const content = (
    <>
      {hasPhoto && <ClaimPhoto claimId={run.claimId} width={300} height={170} />}
      <span><ProcessIcon id={run.workflowId} /> {run.claimId} <time>{time}</time></span>
      <b>{run.result}</b>
      <small>{run.workflowTitle}</small>
    </>
  );
  return (
    <li>
      {onOpen
        ? <button className="run-card" aria-pressed={isOpen} onClick={onOpen}>{content}</button>
        : <Link className="run-card" href={`/runs/${run.id}`}>{content}</Link>}
    </li>
  );
}
