import type {
  Approval,
  EvalRun,
  ModelCall,
  PromptId,
  PromptVersion,
  Release,
  Run,
  RunEvent,
  Task,
  TaskStatus,
  WorkflowId,
} from "@/lib/types";

export type NewEvent = Omit<RunEvent, "runId" | "sequence">;
export type NewTask = Pick<Task, "id" | "stepId" | "maxAttempts" | "runAfter">;
export type ApprovalClosing = Pick<Approval, "id" | "decidedBy" | "decidedAt" | "note"> & {
  status: Exclude<Approval["status"], "pending">;
};

/**
 * Everything that changes together after a step. It is saved whole or not at all, which is what lets a run pick up
 * after a crash: there is never a finished step without its next task, or a cost without its step.
 */
export type Change = {
  at: string;
  /** The run as it should become. `revision` still holds the number that was read. */
  run: Run;
  events: NewEvent[];
  /** Must still be leased by the same worker for the same attempt, or the whole change is refused. */
  finishTask?: { task: Task; status: Exclude<TaskStatus, "leased" | "dropped">; error?: string; runAfter?: string };
  enqueue?: NewTask;
  /** Takes the run's waiting tasks out of the queue. */
  dropTasks?: boolean;
  modelCall?: ModelCall;
  newApproval?: Approval;
  closeApproval?: ApprovalClosing;
};

export type SpendRequest = {
  taskId: string;
  workflowId: WorkflowId;
  day: string;
  amountNanos: number;
  limitNanos: number;
  now: string;
  expiresAt: string;
};

/** All stored data goes through here. `memoryStore` runs the example, `sqlStore` speaks to Postgres. */
export type Store = {
  /** Throws StaleWriteError when the run or the lease has moved on. */
  commit(change: Change): Promise<Run>;
  /** Hands one due task to one worker, including tasks whose worker let the lease run out. */
  claimTask(worker: string, now: string, leaseUntil: string): Promise<{ task: Task; takenOver: boolean } | null>;
  /** Closes a task whose run no longer needs it. */
  dropTask(taskId: string, at: string): Promise<void>;
  /** Sets money aside before a model call. False when spent plus set-aside money would pass the limit. */
  reserveSpend(request: SpendRequest): Promise<boolean>;

  run(id: string): Promise<Run | null>;
  runs(): Promise<Run[]>;
  events(runId?: string): Promise<RunEvent[]>;
  tasks(): Promise<Task[]>;
  modelCalls(): Promise<ModelCall[]>;
  approvals(): Promise<Approval[]>;

  /** Prompt versions, releases and eval results are only ever added. */
  promptVersions(promptId?: PromptId): Promise<PromptVersion[]>;
  addPromptVersion(version: PromptVersion): Promise<void>;
  releases(promptId?: PromptId): Promise<Release[]>;
  addRelease(release: Release): Promise<void>;
  evalRuns(promptId?: PromptId): Promise<EvalRun[]>;
  addEvalRun(run: EvalRun): Promise<void>;
};
