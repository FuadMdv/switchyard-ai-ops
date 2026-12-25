import type { WorkflowId } from "@/lib/types";
import { claimIntake } from "./claim-intake";
import { coverageCheck } from "./coverage-check";
import { customerUpdate } from "./customer-update";
import type { Workflow } from "./definition";
import { estimateReview } from "./estimate-review";

/** Every version a stored run may still need. The last one of an id is used for new runs. */
export const workflows: readonly Workflow[] = [claimIntake, coverageCheck, estimateReview, customerUpdate];

export function currentWorkflow(id: WorkflowId, list = workflows) {
  const workflow = list.filter((item) => item.id === id).at(-1);
  if (!workflow) throw new Error(`There is no workflow ${id}`);
  return workflow;
}

export function workflowOf(run: { workflowId: WorkflowId; workflowVersion: number }, list = workflows) {
  const workflow = list.find(({ id, version }) => id === run.workflowId && version === run.workflowVersion);
  if (!workflow) throw new Error(`Workflow ${run.workflowId} version ${run.workflowVersion} is gone`);
  return workflow;
}
