import {
  amendRun,
  askAgain,
  cancelRun,
  decideApproval,
  expireApprovals,
  requeueRun,
  resumeRun,
  startRun,
  type DecisionInput,
} from "@/engine/actions";
import { addPromptVersion, promote, rollBack, startEval } from "@/engine/releases";
import { workUntilIdle } from "@/engine/worker";
import { Refusal } from "@/lib/refusal";
import type { Person, PromptId, PromptPin } from "@/lib/types";
import { claimFiles } from "@/server/seed/claims";
import { requireRole } from "./access";
import type { Platform } from "./platform";
import type { RunActionInput, StartRunInput } from "./requests";

const WORKER = "worker-1";

/** What people can do. Every method checks the role first, whatever the screen showed. */
export function createService({ deps }: Platform) {
  /** There is no separate worker process in the example, so each action also does the work that is due. */
  const work = async () => {
    const expired = await expireApprovals(deps);
    return { expired, stepsDone: await workUntilIdle(deps, WORKER) };
  };
  const afterwards = async (runId: string) => {
    await work();
    return { runId, status: (await deps.store.run(runId))!.status };
  };

  return {
    async startRun(person: Person, { workflowId, claimId }: StartRunInput) {
      requireRole(person, "operator");
      if (!claimFiles.some(({ claim }) => claim.claimId === claimId)) throw new Refusal(404, `There is no claim ${claimId}.`);
      // Failed runs have an end time, so they do not block a fresh start.
      const isRunning = (await deps.store.runs()).some(
        (run) => run.workflowId === workflowId && run.claimId === claimId && run.finishedAt === null,
      );
      if (isRunning) throw new Refusal(409, "This workflow is already open for this claim.");
      return afterwards((await startRun(deps, { workflowId, claimId, by: person.id })).id);
    },

    async actOnRun(person: Person, runId: string, input: RunActionInput) {
      requireRole(person, "operator");
      switch (input.action) {
        case "cancel":
          await cancelRun(deps, runId, person, input.reason);
          break;
        case "requeue":
          await requeueRun(deps, runId, person, input.reason);
          break;
        case "resume":
          await resumeRun(deps, runId, person);
          break;
        case "ask_again":
          await askAgain(deps, runId, person);
          break;
        case "amend":
          await amendRun(deps, runId, person, input.values);
          break;
      }
      return afterwards(runId);
    },

    async decide(person: Person, approvalId: string, input: DecisionInput) {
      requireRole(person, "approver");
      return afterwards((await decideApproval(deps, approvalId, person, input)).id);
    },

    async tick(person: Person) {
      requireRole(person, "operator");
      return work();
    },

    async addPromptVersion(person: Person, promptId: PromptId, input: { system: string; note: string }) {
      requireRole(person, "operator");
      return addPromptVersion(deps, promptId, person, input);
    },

    async runEval(person: Person, promptId: PromptId, pin: PromptPin) {
      requireRole(person, "operator");
      return startEval(deps, deps.models, promptId, pin, person.id);
    },

    async promote(person: Person, promptId: PromptId, pin: PromptPin, reason: string) {
      requireRole(person, "approver");
      return promote(deps, promptId, person, pin, reason);
    },

    async rollBack(person: Person, promptId: PromptId, reason: string) {
      requireRole(person, "approver");
      return rollBack(deps, promptId, person, reason);
    },
  };
}
