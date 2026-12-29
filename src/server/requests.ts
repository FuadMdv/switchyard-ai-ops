import { z } from "zod";
import { MODEL_IDS, PROMPT_IDS, RUN_STATUSES, WORKFLOW_IDS } from "@/lib/types";

/** The shape of every request. Lengths are capped so one request cannot flood the log. */

const reason = z.string().trim().min(5, "Write a short reason.").max(500);
const pin = { version: z.number().int().positive(), model: z.enum(MODEL_IDS, "Choose a model.") };

export const promptIdSchema = z.enum(PROMPT_IDS, "There is no such prompt.");

export const runFilterSchema = z.object({
  workflow: z.enum(WORKFLOW_IDS).optional(),
  status: z.enum(RUN_STATUSES).optional(),
  claim: z.string().trim().max(20).optional(),
});
export type RunFilter = z.infer<typeof runFilterSchema>;

export const startRunSchema = z.strictObject({
  workflowId: z.enum(WORKFLOW_IDS, "Choose a workflow."),
  claimId: z.string().regex(/^PB-\d{4}$/, "A claim number looks like PB-4401."),
});
export type StartRunInput = z.infer<typeof startRunSchema>;

export const runActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("cancel"), reason }),
  z.strictObject({ action: z.literal("requeue"), reason }),
  z.strictObject({ action: z.literal("resume") }),
  z.strictObject({ action: z.literal("ask_again") }),
  z.strictObject({ action: z.literal("amend"), values: z.record(z.string().max(40), z.union([z.number(), z.string().max(300)])) }),
]);
export type RunActionInput = z.infer<typeof runActionSchema>;

export const decisionSchema = z.strictObject({
  decision: z.enum(["approve", "reject"]),
  actionHash: z.string().regex(/^[0-9a-f]{64}$/, "Reload the page and check the payment again."),
  note: reason,
});

export const newVersionSchema = z.strictObject({
  system: z.string().trim().min(40, "Write the whole prompt.").max(8000),
  note: reason,
});

export const evalSchema = z.strictObject({ promptId: promptIdSchema, ...pin });

export const releaseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("promote"), ...pin, reason }),
  z.strictObject({ kind: z.literal("rollback"), reason }),
]);

export const compareSchema = z.object({ before: z.string().max(20), after: z.string().max(20) });
export const signInSchema = z.strictObject({
  email: z.string().trim().min(3, "Write your email.").max(200),
  password: z.string().min(1, "Write your password.").max(200),
});
export const sessionSchema = z.strictObject({ personId: z.string().max(40) });
