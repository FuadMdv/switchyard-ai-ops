import type { z } from "zod";
import type { Json, RunState, WorkflowId } from "@/lib/types";
import type { PromptTask } from "@/prompts/task";

type StepBase = { id: string; title: string };

export type AiStep = StepBase & {
  kind: "ai";
  // The input and output types meet inside `aiStep`. Past that point the engine treats both as unknown.
  task: PromptTask<unknown, unknown>;
  input(state: RunState): unknown;
  next: string;
};

export type ToolStep = StepBase & {
  kind: "tool";
  tool: string;
  args(state: RunState): { [key: string]: Json };
  output: z.ZodType;
  next: string;
};

/** Waits for a person to agree to the exact call that the step named in `guards` is about to make. */
export type ApprovalStep = StepBase & { kind: "approval"; guards: string; next: string };

export type ConditionStep = StepBase & {
  kind: "condition";
  /** The first branch that holds is taken. The last one has no test. */
  branches: { label: string; when?(state: RunState): boolean; next: string }[];
};

/** Where a run stops. `needsPerson` marks results someone has to pick up. */
export type EndStep = StepBase & { kind: "end"; needsPerson: boolean };

export type Step = AiStep | ToolStep | ApprovalStep | ConditionStep | EndStep;

export type Workflow = {
  id: WorkflowId;
  version: number;
  title: string;
  purpose: string;
  allowedTools: readonly string[];
  dailyBudgetNanos: number;
  maxAttempts: number;
  first: string;
  steps: readonly Step[];
  /** Values a person may change while the run waits for approval. `check` returns a reason to refuse. */
  amendments?: { schema: z.ZodType<Record<string, unknown>>; check(state: RunState, values: Record<string, unknown>): string | null };
};

/** Ties a step's input to what its prompt expects, and checks both at compile time. */
export function aiStep<Input, Output>(step: {
  id: string;
  task: PromptTask<Input, Output>;
  input(state: RunState): Input;
  next: string;
}): AiStep {
  return { ...step, kind: "ai", title: step.task.title, task: step.task as unknown as PromptTask<unknown, unknown> };
}

/** Reads what an earlier step saved, and checks it again on the way out of storage. */
export function resultOf<T>(state: RunState, stepId: string, schema: z.ZodType<T>): T {
  if (!(stepId in state.results)) throw new Error(`Step ${stepId} has not finished yet`);
  return schema.parse(state.results[stepId]);
}

export function findStep(workflow: Workflow, stepId: string) {
  const step = workflow.steps.find(({ id }) => id === stepId);
  if (!step) throw new Error(`Workflow ${workflow.id} has no step ${stepId}`);
  return step;
}

export const nextSteps = (step: Step): string[] => {
  if (step.kind === "end") return [];
  return step.kind === "condition" ? step.branches.map(({ next }) => next) : [step.next];
};

/** Finds mistakes in a definition before any run uses it. */
export function definitionProblems(workflow: Workflow): string[] {
  const problems: string[] = [];
  const byId = new Map(workflow.steps.map((step) => [step.id, step]));
  if (byId.size !== workflow.steps.length) problems.push("Two steps share an id");
  if (!byId.has(workflow.first)) problems.push(`The first step ${workflow.first} does not exist`);

  for (const step of workflow.steps) {
    for (const next of nextSteps(step)) if (!byId.has(next)) problems.push(`${step.id} leads to ${next}, which does not exist`);
    if (step.kind === "tool" && !workflow.allowedTools.includes(step.tool)) problems.push(`${step.id} uses ${step.tool}, which is not allowed`);
    if (step.kind === "approval" && byId.get(step.guards)?.kind !== "tool") problems.push(`${step.id} guards ${step.guards}, which is not a tool step`);
    if (step.kind === "condition" && step.branches.findIndex(({ when }) => !when) !== step.branches.length - 1) {
      problems.push(`${step.id} needs exactly one branch without a test, at the end`);
    }
  }

  const reached = new Set<string>();
  /** Steps on the current path. Meeting one again means the run could go around forever. */
  const visit = (id: string, path: string[]) => {
    if (path.includes(id)) return void problems.push(`Steps go in a circle at ${id}`);
    if (reached.has(id)) return;
    reached.add(id);
    const step = byId.get(id);
    if (step) for (const next of nextSteps(step)) visit(next, [...path, id]);
  };
  visit(workflow.first, []);
  for (const { id } of workflow.steps) if (!reached.has(id)) problems.push(`${id} can never be reached`);
  return problems;
}
