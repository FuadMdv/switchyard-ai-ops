"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { useSend } from "./use-send";

/** Does the work that is due. The example has no worker of its own. */
export function WorkButton({ hasWork }: { hasWork: boolean }) {
  const { send, error, isSending } = useSend();
  const [stepsDone, setDone] = useState<number | null>(null);
  const answer = error ?? (stepsDone === null ? null : stepsDone === 1 ? "1 step done" : `${stepsDone} steps done`);
  return (
    <div className="work">
      {answer && <span className={error ? "bad" : "quiet"} role="status">{answer}</span>}
      <button className="btn btn-primary" disabled={isSending || !hasWork} onClick={async () => setDone((await send<{ stepsDone: number }>("/api/queue/tick"))?.stepsDone ?? null)}><Play /> Run what is due</button>
    </div>
  );
}
