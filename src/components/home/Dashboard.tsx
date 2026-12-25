"use client";

import { CircleCheck, CalendarDays, ChartColumn, Hand, HandCoins, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { formatDollars } from "@/lib/format";
import { formatDay, formatTime } from "@/lib/words";
import type { Home } from "@/server/views/home";
import type { BoardRun } from "@/server/views/run-board";
import { ColumnsKey, DayColumns, dayName } from "../DayColumns";
import { ProcessIcon } from "../ProcessIcon";
import { PaymentCard } from "./PaymentCard";

const FIRST_ROWS = 4;

/** Three figures, the runs by day, the runs behind them, and the payment to decide. */
export function Dashboard({ home }: { home: Home }) {
  const { today, days, runs, totals, payments, waiting, decisions } = home;
  const [day, setDay] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const busiest = Math.max(1, ...days.map((each) => runs.filter((run) => run.day === each).length));
  // A decision makes the list shorter, so the position may point past its end.
  const index = Math.min(position, payments.length - 1);

  function openPayment(runId: string) {
    setPosition(payments.findIndex((payment) => payment.runId === runId));
    // On a phone the card is above the list, out of sight.
    card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="home">
      <section className="figures" aria-label="Two weeks in short">
        <div className="card"><h2><CircleCheck /> Finished alone</h2><p><b>{totals.alone}</b> of {totals.runs} runs</p></div>
        <div className="card"><h2><Hand /> Waiting for a person</h2><p><b>{waiting.length}</b> {waiting.length === 1 ? "run" : "runs"}</p></div>
        <div className="card"><h2><HandCoins /> Payments to approve</h2><p><b>{formatDollars(home.paymentsCents)}</b> total</p></div>
      </section>

      <section className="card home-chart">
        <header><h2><ChartColumn /> Runs by day</h2><ColumnsKey runs={runs} /></header>
        <DayColumns days={days} runs={runs} busiest={busiest} today={today} shown={day} onShow={setDay} />
      </section>

      <RunList
        key={day}
        title={day ? <><CalendarDays /> {dayName(day, today)}</> : <><Hand /> Waiting</>}
        runs={day ? runs.filter((run) => run.day === day) : waiting}
        when={({ createdAt, updatedAt }) => (day ? formatTime(createdAt) : updatedAt.startsWith(today) ? formatTime(updatedAt) : formatDay(updatedAt))}
        paymentRunId={payments[index]?.runId}
        onPayment={openPayment}
        isPayment={(runId) => payments.some((payment) => payment.runId === runId)}
        onClose={day ? () => setDay(null) : undefined}
      />

      <div className="home-payment" ref={card}><PaymentCard payments={payments} index={index} decisions={decisions} onMove={setPosition} /></div>
    </div>
  );
}

type RunListProps = {
  title: React.ReactNode;
  runs: BoardRun[];
  when: (run: BoardRun) => string;
  paymentRunId?: string;
  isPayment: (runId: string) => boolean;
  onPayment: (runId: string) => void;
  onClose?: () => void;
};

/** A payment opens in the card next to the list, every other run on its own page. */
function RunList({ title, runs, when, paymentRunId, isPayment, onPayment, onClose }: RunListProps) {
  const [isOpen, setOpen] = useState(false);
  const shown = isOpen ? runs : runs.slice(0, FIRST_ROWS);

  return (
    <section className="card home-list">
      <header>
        <h2>{title}</h2>
        {shown.length < runs.length && <button className="more" onClick={() => setOpen(true)}>Show all {runs.length}</button>}
        {onClose && <button className="icon-btn" aria-label="Back to the waiting runs" onClick={onClose}><X /></button>}
      </header>
      <ul aria-live="polite">
        {shown.map((run) => {
          const row = (
            <>
              <i><ProcessIcon id={run.workflowId} /></i>
              <b>{run.result}</b>
              <span>{run.workflowTitle}, {run.claimId}</span>
              <time>{when(run)}</time>
            </>
          );
          return (
            <li key={run.id}>
              {isPayment(run.id)
                ? <button aria-pressed={run.id === paymentRunId} onClick={() => onPayment(run.id)}>{row}</button>
                : <Link href={`/runs/${run.id}`}>{row}</Link>}
            </li>
          );
        })}
      </ul>
      {runs.length === 0 && <p>Nothing waits. New claims go on without you.</p>}
    </section>
  );
}
