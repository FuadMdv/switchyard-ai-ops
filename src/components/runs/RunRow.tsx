import type { BoardRun } from "@/server/views/run-board";
import { ProcessIcon } from "../ProcessIcon";

/** One dash for every step of the run, orange up to where it stands. */
export function RunRow({ run: { result, claimId, workflowId, workflowTitle, marks }, time }: { run: BoardRun; time: string }) {
  const done = marks.filter(({ state }) => state === "done").length;
  return (
    <>
      <i><ProcessIcon id={workflowId} /></i>
      {/* A policy number such as HO-70999 stays on one line. */}
      <span><b>{result.replaceAll("-", "\u2011")}</b><small>{claimId}, {workflowTitle.toLowerCase()}</small></span>
      <span className="run-steps" role="img" aria-label={`${done} of ${marks.length} steps done`}>{marks.map(({ state }, i) => <i key={i} data-state={state} />)}</span>
      <span className="rows-end">{time}</span>
    </>
  );
}
