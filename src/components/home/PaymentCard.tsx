"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, ReceiptText, ScanText, Timer } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatDollars } from "@/lib/format";
import { formatDay, formatMinutes, formatTime } from "@/lib/words";
import type { Home, Payment } from "@/server/views/home";
import { Bill } from "../Bill";
import { ClaimPhoto } from "./ClaimPhoto";
import { Decision } from "./Decision";

type PaymentCardProps = Pick<Home, "payments" | "decisions"> & { index: number; onMove: (index: number) => void };

/** One payment at a time: who gets it, what Claude found in the estimate, and the choice. */
export function PaymentCard({ payments, index, decisions, onMove }: PaymentCardProps) {
  const [done, setDone] = useState<string | null>(null);
  const payment = payments[index];

  return (
    <section className="card payment" aria-label="The payment to decide">
      <header>
        <h2><ReceiptText /> {!payment ? "Payments" : payment.canDecide ? "Approve this payment?" : "Waits for approval"}</h2>
        {payments.length > 1 && (
          <div className="pager">
            <button aria-label="Previous payment" disabled={index === 0} onClick={() => onMove(index - 1)}><ChevronLeft /></button>
            <span>{index + 1} of {payments.length}</span>
            <button aria-label="Next payment" disabled={index === payments.length - 1} onClick={() => onMove(index + 1)}><ChevronRight /></button>
          </div>
        )}
      </header>
      {done && <p className="payment-done" role="status"><CircleCheck /> {done}</p>}
      {payment
        ? <PaymentCase key={payment.id} payment={payment} earlier={decisions.find(({ claimId }) => claimId === payment.claimId)} onDecided={setDone} />
        : <p className="payment-none">No payment waits. Anything over $5,000 stops here before money moves.</p>}
    </section>
  );
}

type PaymentCaseProps = { payment: Payment; earlier?: Home["decisions"][number]; onDecided: (sentence: string) => void };

function PaymentCase({ payment, earlier, onDecided }: PaymentCaseProps) {
  const { evidence, amountCents, claimId, minutesLeft, objection, canDecide, runId } = payment;
  return (
    <>
      <div className="slab">
        <div>
          <b>{evidence?.customerName ?? "Name hidden"}</b>
          {evidence && <small>{evidence.contractor}</small>}
          <strong>{formatDollars(amountCents)}</strong>
          <p><Timer /> {formatMinutes(minutesLeft ?? 0)} left</p>
        </div>
        {evidence && <ClaimPhoto claimId={claimId} width={136} height={152} />}
      </div>
      {evidence ? (
        <>
          <Finding summary={evidence.summary} />
          <Bill evidence={evidence}>
            <tr><th scope="row">Deductible</th><td>−{formatDollars(evidence.deductibleCents)}</td></tr>
            {/* A person may have asked for less than the estimate allows. */}
            {amountCents < evidence.payableCents && <tr><th scope="row">Lowered by a person</th><td>−{formatDollars(evidence.payableCents - amountCents)}</td></tr>}
          </Bill>
        </>
      ) : (
        <dl className="payment-facts">
          <div><dt>Asked by</dt><dd>{payment.requestedBy}</dd></div>
          <div><dt>Runs out</dt><dd>{formatDay(payment.expiresAt)}, {formatTime(payment.expiresAt)}</dd></div>
          <div><dt>Customer and estimate</dt><dd>Hidden from your role</dd></div>
        </dl>
      )}
      {earlier && <p className="payment-earlier">{earlier.decidedBy} {earlier.status} it on {formatDay(earlier.decidedAt)}: “{earlier.note}”</p>}
      <div className="payment-end">
        {canDecide ? <Decision payment={payment} onDecided={onDecided} /> : <p>{objection}</p>}
        <Link className="more" href={`/runs/${runId}`}>See the whole run <ArrowUpRight /></Link>
      </div>
    </>
  );
}

/** Claude ends with what matters most, so the last sentence comes first and larger. */
function Finding({ summary }: { summary: string }) {
  const sentences = summary.split(/(?<=\.) /);
  const rest = sentences.slice(0, -1).join(" ");
  return <div className="payment-finding"><ScanText /><p>{sentences.at(-1)}{rest && <span>{rest}</span>}</p></div>;
}
