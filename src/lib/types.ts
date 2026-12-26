export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export const ROLES = ["viewer", "operator", "approver"] as const;
export type Role = (typeof ROLES)[number];
export type Person = { id: string; name: string; title: string; role: Role };

/** Used as the author of anything no person started, such as a claim that arrived by email. */
export const SYSTEM = "system";

export const MODEL_IDS = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export const PROMPT_IDS = ["notice-reader", "coverage-reader", "estimate-reviewer", "letter-writer"] as const;
export type PromptId = (typeof PROMPT_IDS)[number];

export const WORKFLOW_IDS = ["claim-intake", "coverage-check", "estimate-review", "customer-update"] as const;
export type WorkflowId = (typeof WORKFLOW_IDS)[number];

export const RUN_STATUSES = [
  "queued",
  "running",
  "retrying",
  "waiting_approval",
  "approval_expired",
  "budget_hold",
  "completed",
  "rejected",
  "canceled",
  "failed",
  "dead_letter",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** Which prompt version and model an AI step uses. */
export type PromptPin = { version: number; model: ModelId };

export type RunState = {
  claimId: string;
  /** What each finished step returned, by step id. A run resumes from here. */
  results: Record<string, unknown>;
  /** Values a person changed while the run was waiting. */
  amendments: Record<string, unknown>;
  amendedBy: string | null;
};

export type Run = {
  id: string;
  workflowId: WorkflowId;
  workflowVersion: number;
  claimId: string;
  status: RunStatus;
  /** The step to do next, or the last one touched when the run is over. */
  stepId: string;
  startedBy: string;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  outcome: string | null;
  /** Fixed when the run starts, so a promotion never changes a run half-way. */
  pins: Partial<Record<PromptId, PromptPin>>;
  state: RunState;
  /** Goes up with every save. A writer holding an older number is refused. */
  revision: number;
};

export const EVENT_TYPES = [
  "run_created",
  "model_called",
  "tool_called",
  "branch_taken",
  "step_completed",
  "step_failed",
  "retry_scheduled",
  "lease_expired",
  "dead_lettered",
  "run_failed",
  "budget_blocked",
  "approval_requested",
  "approval_decided",
  "approval_expired",
  "approval_superseded",
  "approval_not_needed",
  "amended",
  "requeued",
  "resumed",
  "run_completed",
  "canceled",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Data that went through `redact`. Only `src/lib/redact.ts` can make one. */
export type Redacted = { [key: string]: Json } & { readonly __redacted?: unique symbol };

export type RunEvent = {
  runId: string;
  /** 1, 2, 3... within the run. */
  sequence: number;
  at: string;
  type: EventType;
  stepId: string | null;
  /** A person id, a worker id, or "system". */
  actor: string;
  attempt: number | null;
  data: Redacted;
};

export type TaskStatus = "queued" | "leased" | "done" | "dead" | "dropped";

/** One step of one run, waiting for a worker or being done by one. */
export type Task = {
  id: string;
  runId: string;
  stepId: string;
  status: TaskStatus;
  /** Counts claims, so a worker that dies uses up an attempt too. */
  attempt: number;
  maxAttempts: number;
  runAfter: string;
  leaseOwner: string | null;
  leaseUntil: string | null;
  lastError: string | null;
  createdAt: string;
  finishedAt: string | null;
};

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };

/** "recorded" answers are saved in the repo. "live" ones came from the Claude API. */
export type AnswerSource = "recorded" | "live";

export type ModelCall = {
  id: string;
  runId: string;
  workflowId: WorkflowId;
  stepId: string;
  attempt: number;
  promptId: PromptId;
  promptVersion: number;
  model: ModelId;
  usage: Usage;
  /** Billionths of a dollar, so sums stay exact whole numbers. */
  costNanos: number;
  latencyMs: number;
  source: AnswerSource;
  accepted: boolean;
  at: string;
};

export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "superseded";

/** The exact tool call a person agrees to. */
export type Action = { runId: string; stepId: string; tool: string; args: { [key: string]: Json } };

export type Approval = {
  id: string;
  runId: string;
  stepId: string;
  action: Action;
  actionHash: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
};

export type PromptVersion = {
  promptId: PromptId;
  version: number;
  system: string;
  note: string;
  createdBy: string;
  createdAt: string;
  checksum: string;
};

/** A line in the release log. The newest line of a prompt is what new runs use. */
export type Release = {
  id: string;
  promptId: PromptId;
  version: number;
  model: ModelId;
  kind: "first" | "promote" | "rollback";
  by: string;
  at: string;
  reason: string;
  evalRunId: string | null;
};

export type Check = { name: string; passed: boolean; detail: string | null };

export type CaseResult = {
  caseId: string;
  passed: boolean;
  checks: Check[];
  /** What the model answered. Missing in results from before answers were kept. */
  output?: unknown;
  usage: Usage;
  costNanos: number;
  latencyMs: number;
};

export type EvalRun = {
  id: string;
  promptId: PromptId;
  promptVersion: number;
  promptChecksum: string;
  model: ModelId;
  /** Changes whenever a case is added or edited, which makes older results out of date. */
  datasetChecksum: string;
  source: AnswerSource;
  startedBy: string;
  at: string;
  results: CaseResult[];
};
