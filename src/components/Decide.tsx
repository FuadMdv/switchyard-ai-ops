"use client";

import { Check, Pencil, Play, RotateCcw, Send, X } from "lucide-react";
import { useRef, useState } from "react";
import type { PersonAction } from "@/engine/run-states";
import { formatDollars } from "@/lib/format";
import { useSend } from "./use-send";

type DecideProps = {
  runId: string;
  actions: PersonAction[];
  /** The open request for payment, if there is one. */
  approval: { id: string; actionHash: string; amountCents: number; canDecide: boolean; objection: string | null } | null;
  mostPayableCents: number | null;
};

const SHORTEST_REASON = 5;

/** Everything a person can do with a run that waits. The server checks each of these again. */
export function Decide({ runId, actions, approval, mostPayableCents }: DecideProps) {
  const { send, error, isSending } = useSend();
  const [note, setNote] = useState("");
  const [needsReason, setNeedsReason] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const can = (action: PersonAction) => actions.includes(action);
  const act = (body: object) => send(`/api/runs/${runId}/actions`, body);
  const decide = (decision: "approve" | "reject") => send(`/api/approvals/${approval!.id}/decision`, { decision, actionHash: approval!.actionHash, note });
  /** Sends only with a reason, and points to the field when it is missing. */
  const withReason = (action: () => void) => {
    if (note.trim().length >= SHORTEST_REASON) return action();
    setNeedsReason(true);
    field.current?.focus();
  };

  if (!actions.length && !approval) return null;

  if (amount !== null) {
    const cents = Math.round(Number(amount) * 100);
    return (
      <form className="decide" onSubmit={async (event) => { event.preventDefault(); if (await act({ action: "amend", values: { amountCents: cents } })) setAmount(null); }}>
        <label className="amount">New amount<span>$<input autoFocus inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="New amount in dollars" /></span></label>
        {mostPayableCents !== null && <small>At most {formatDollars(mostPayableCents)}</small>}
        <div className="buttons">
          <button type="button" className="btn" onClick={() => setAmount(null)}><X /> Keep the old one</button>
          <button className="btn btn-primary" disabled={isSending || !(cents > 0)}><Check /> Save the amount</button>
        </div>
        {error && <p className="bad" role="alert">{error}</p>}
      </form>
    );
  }

  const problem = error ?? (needsReason ? "Write a short reason first." : null);
  return (
    <div className="decide">
      {approval?.objection && <p>{approval.objection}</p>}
      {(approval?.canDecide || can("requeue") || can("cancel")) && (
        <input ref={field} className="input" value={note} aria-invalid={needsReason || undefined} onChange={(event) => { setNote(event.target.value); setNeedsReason(false); }} placeholder="Reason, goes into the history" aria-label="Reason" maxLength={500} />
      )}
      <div className="buttons">
        {approval?.canDecide && <button className="btn btn-primary" disabled={isSending} onClick={() => withReason(() => decide("approve"))}><Check /> Approve {formatDollars(approval.amountCents)}</button>}
        {approval?.canDecide && <button className="btn" disabled={isSending} onClick={() => withReason(() => decide("reject"))}><X /> Reject</button>}
        {can("requeue") && <button className="btn btn-primary" disabled={isSending} onClick={() => withReason(() => act({ action: "requeue", reason: note }))}><RotateCcw /> Try again</button>}
        {can("resume") && <button className="btn btn-primary" disabled={isSending} onClick={() => act({ action: "resume" })}><Play /> Continue</button>}
        {can("ask_again") && <button className="btn btn-primary" disabled={isSending} onClick={() => act({ action: "ask_again" })}><Send /> Ask again</button>}
        {can("amend") && <button className="btn" disabled={isSending} onClick={() => setAmount(String((approval?.amountCents ?? mostPayableCents ?? 0) / 100))}><Pencil /> Change the amount</button>}
        {can("cancel") && !approval?.canDecide && <button className="btn" disabled={isSending} onClick={() => withReason(() => act({ action: "cancel", reason: note }))}><X /> Cancel the run</button>}
      </div>
      {problem && <p className="bad" role="alert">{problem}</p>}
    </div>
  );
}
