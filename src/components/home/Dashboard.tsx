"use client";

import { useRef, useState } from "react";
import type { Home } from "@/server/views/home";
import { DayChart } from "./DayChart";
import { HomeFigures } from "./HomeFigures";
import { PaymentCard } from "./PaymentCard";
import { RunTable } from "./RunTable";

/** Three figures, the runs by day, the open runs, and on the right the payment to decide. */
export function Dashboard({ home }: { home: Home }) {
  const { payments, decisions } = home;
  const [position, setPosition] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  // A decision makes the list shorter, so the position may point past its end.
  const index = Math.min(position, payments.length - 1);

  function openPayment(runId: string) {
    setPosition(payments.findIndex((payment) => payment.runId === runId));
    // On a phone the card is above the list, out of sight.
    card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="board">
      <div className="board-work">
        <HomeFigures home={home} />
        <DayChart days={home.days} runs={home.runs} today={home.today} shown={day} onShow={setDay} />
        <RunTable home={home} day={day} openRunId={payments[index]?.runId} onPayment={openPayment} onClear={() => setDay(null)} />
      </div>
      <div className="board-side" ref={card}><PaymentCard payments={payments} index={index} decisions={decisions} onMove={setPosition} /></div>
    </div>
  );
}
