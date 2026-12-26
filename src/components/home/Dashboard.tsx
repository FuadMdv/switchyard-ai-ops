"use client";

import { useRef, useState } from "react";
import type { Home } from "@/server/views/home";
import { PaymentCard } from "./PaymentCard";
import { RunList } from "./RunList";
import { RunShare } from "./RunShare";

/** How much Claude did alone, the runs by who has them now, and the payment to decide. */
export function Dashboard({ home }: { home: Home }) {
  const { payments, decisions } = home;
  const [position, setPosition] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  // A decision makes the list shorter, so the position may point past its end.
  const index = Math.min(position, payments.length - 1);

  function openPayment(runId: string) {
    setPosition(payments.findIndex((payment) => payment.runId === runId));
    // On a phone the card is above the list, out of sight.
    card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="home">
      <RunShare {...home} />
      <RunList home={home} openRunId={payments[index]?.runId} onPayment={openPayment} />
      <div className="home-payment" ref={card}><PaymentCard payments={payments} index={index} decisions={decisions} onMove={setPosition} /></div>
    </div>
  );
}
