"use client";

import { Check, FlaskConical, Undo2, X } from "lucide-react";
import { useState } from "react";
import { useSend } from "./use-send";

type Pin = { version: number; model: string };

/** Puts a tested version to work, or goes back to the one before. Both leave a reason in the log. */
export function ReleaseButton({ promptId, label, release }: { promptId: string; label: string; release: ({ kind: "promote" } & Pin) | { kind: "rollback" } }) {
  const { send, error, isSending } = useSend();
  const [reason, setReason] = useState<string | null>(null);
  const icon = release.kind === "promote" ? <Check /> : <Undo2 />;
  if (reason === null) return <button className="btn" onClick={() => setReason("")}>{icon} {label}</button>;
  return (
    <form className="release" onSubmit={async (event) => { event.preventDefault(); if (await send(`/api/prompts/${promptId}/releases`, { ...release, reason })) setReason(null); }}>
      <input className="input" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why?" aria-label="Reason" />
      <button className="btn btn-primary" disabled={isSending || reason.trim().length < 5}>{icon} {label}</button>
      <button type="button" className="icon-btn" aria-label="Close" onClick={() => setReason(null)}><X /></button>
      {error && <p className="bad" role="alert">{error}</p>}
    </form>
  );
}

export function TestButton({ promptId, version, model }: { promptId: string } & Pin) {
  const { send, error, isSending } = useSend();
  return (
    <>
      <button className="btn" disabled={isSending} onClick={() => send("/api/evals", { promptId, version, model })}><FlaskConical /> {isSending ? "Testing" : "Test again"}</button>
      {error && <p className="bad" role="alert">{error}</p>}
    </>
  );
}
