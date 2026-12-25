"use client";

import { Play, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useSend } from "./use-send";

type StartRunProps = { workflows: { id: string; title: string }[]; claimIds: string[]; isMain?: boolean };

export function StartRun({ workflows, claimIds, isMain = true }: StartRunProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const { send, error, isSending } = useSend();
  const [workflowId, setWorkflow] = useState(workflows[0].id);
  const [claimId, setClaim] = useState(claimIds[0]);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    const started = await send<{ runId: string }>("/api/runs", { workflowId, claimId });
    if (started) router.push(`/runs/${started.runId}`);
  }

  return (
    <>
      <button className={isMain ? "btn btn-primary" : "btn"} onClick={() => dialog.current?.showModal()}><Plus /> Start a run</button>
      <dialog ref={dialog}>
        <form onSubmit={start}>
          <header><h2>Start a run</h2><button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><X /></button></header>
          <label>Process<select className="input" value={workflowId} onChange={(event) => setWorkflow(event.target.value)}>{workflows.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label>
          <label>Claim<select className="input" value={claimId} onChange={(event) => setClaim(event.target.value)}>{claimIds.map((id) => <option key={id}>{id}</option>)}</select></label>
          {error && <p className="bad" role="alert">{error}</p>}
          <button className="btn btn-primary" disabled={isSending}><Play /> Start</button>
        </form>
      </dialog>
    </>
  );
}
