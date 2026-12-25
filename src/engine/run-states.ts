import type { RunStatus } from "@/lib/types";

export type Signal =
  | "claim"
  | "advance"
  | "finish"
  | "retry"
  | "fail"
  | "exhaust"
  | "ask"
  | "approve"
  | "reject"
  | "expire"
  | "amend"
  | "ask_again"
  | "hold"
  | "resume"
  | "requeue"
  | "cancel";

/** The whole life of a run. A signal missing from a state is not allowed in it. */
const TRANSITIONS: Record<RunStatus, Partial<Record<Signal, RunStatus>>> = {
  queued: { claim: "running", cancel: "canceled" },
  running: {
    claim: "running", // the next step, or a step taken over from a worker that died
    advance: "running",
    finish: "completed",
    retry: "retrying",
    fail: "failed",
    exhaust: "dead_letter",
    ask: "waiting_approval",
    hold: "budget_hold",
    cancel: "canceled",
  },
  retrying: { claim: "running", cancel: "canceled" },
  waiting_approval: {
    approve: "running",
    reject: "rejected",
    expire: "approval_expired",
    amend: "running",
    cancel: "canceled",
  },
  approval_expired: { ask_again: "running", amend: "running", cancel: "canceled" },
  budget_hold: { resume: "queued", cancel: "canceled" },
  failed: { requeue: "queued", cancel: "canceled" },
  dead_letter: { requeue: "queued", cancel: "canceled" },
  completed: {},
  rejected: {},
  canceled: {},
};

export const canApply = (status: RunStatus, signal: Signal) => TRANSITIONS[status][signal] !== undefined;

export function nextStatus(status: RunStatus, signal: Signal): RunStatus {
  const next = TRANSITIONS[status][signal];
  if (!next) throw new Error(`A ${status} run cannot take "${signal}"`);
  return next;
}

/** No more work will happen and no one can bring the run back. */
export const isOver = (status: RunStatus) => Object.keys(TRANSITIONS[status]).length === 0;

/** What a person at the screen may do with a run in this state. */
export const PERSON_ACTIONS = ["amend", "ask_again", "resume", "requeue", "cancel"] as const;
export type PersonAction = (typeof PERSON_ACTIONS)[number];
export const actionsFor = (status: RunStatus) => PERSON_ACTIONS.filter((action) => canApply(status, action));
