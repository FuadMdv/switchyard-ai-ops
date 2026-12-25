import { RunBoard } from "@/components/runs/RunBoard";
import { StartRun } from "@/components/StartRun";
import { claimIdsOf, currentPerson, platform, runBoard, workflowsView } from "@/server";
import { hasRole } from "@/server/access";
import "./runs.css";

/** How much did the AI do alone, and where did it need a person? */
export default async function RunsPage() {
  const [person, opened] = await Promise.all([currentPerson(), platform()]);
  const [{ totals, ...board }, { workflows }, claimIds] = await Promise.all([runBoard(opened, person), workflowsView(opened), claimIdsOf(opened)]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>{totals.alone} of {totals.runs} runs finished alone</h1>
        {hasRole(person, "operator") && <StartRun workflows={workflows} claimIds={claimIds} />}
      </header>
      <RunBoard {...board} />
    </div>
  );
}
