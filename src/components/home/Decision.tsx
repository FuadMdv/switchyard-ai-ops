"use client";

import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import { formatDollars } from "@/lib/format";
import type { Payment } from "@/server/views/home";
import { useSend } from "../use-send";

const SHORTEST_REASON = 5;

export function Decision({ payment, onDecided }: { payment: Payment; onDecided: (sentence: string) => void }) {
  const { send, error, isSending } = useSend();
  const [reason, setReason] = useState("");
  const [needsReason, setNeedsReason] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function decide(decision: "approve" | "reject") {
    if (reason.trim().length < SHORTEST_REASON) {
      setNeedsReason(true);
      field.current?.focus();
      return;
    }
    const answer = await send<{ status: string }>(`/api/approvals/${payment.id}/decision`, { decision, actionHash: payment.actionHash, note: reason });
    if (!answer) return;
    const amount = `${formatDollars(payment.amountCents)} for ${payment.claimId}`;
    // The engine pays right after an approval, but the payment service can still be down.
    onDecided(decision === "reject" ? `You rejected ${amount}.` : answer.status === "completed" ? `Paid ${amount}.` : `You approved ${amount}. The payment is not through yet.`);
  }

  const problem = error ?? (needsReason ? "Write a short reason first." : null);
  return (
    <div className="decision">
      <input ref={field} className="input" value={reason} maxLength={500} placeholder="Reason, goes into the history" aria-label="Reason" aria-invalid={needsReason || undefined} onChange={(event) => { setReason(event.target.value); setNeedsReason(false); }} />
      {problem && <p className="bad" role="alert">{problem}</p>}
      <div>
        <button className="btn btn-primary" disabled={isSending} onClick={() => decide("approve")}><Check /> Approve {formatDollars(payment.amountCents)}</button>
        <button className="btn" disabled={isSending} onClick={() => decide("reject")}><X /> Reject</button>
      </div>
    </div>
  );
}
