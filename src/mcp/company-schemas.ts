import { z } from "zod";

/** The shapes the company's tools speak. The server checks what it sends, and the workflows check what they get. */

export const CAUSES = ["water", "wind", "hail", "fire", "theft", "tree", "lightning", "other"] as const;
export type Cause = (typeof CAUSES)[number];

const cents = z.number().int().nonnegative();

export const estimateLineSchema = z.object({
  number: z.number().int().positive(),
  room: z.string(),
  work: z.string(),
  cents,
});
export type EstimateLine = z.infer<typeof estimateLineSchema>;

export const claimSchema = z.object({
  claimId: z.string(),
  policyNumber: z.string(),
  customerName: z.string(),
  email: z.string(),
  receivedOn: z.iso.date(),
  /** What the customer wrote, word for word. */
  notice: z.string(),
  /** Set by an adjuster after the first call. */
  lossDate: z.iso.date().nullable(),
  cause: z.enum(CAUSES).nullable(),
  estimate: z.object({ contractor: z.string(), lines: z.array(estimateLineSchema) }).nullable(),
  /** Facts an adjuster has confirmed and the customer may be told. */
  updates: z.array(z.string()),
  nextStep: z.string().nullable(),
});
export type Claim = z.infer<typeof claimSchema>;

export const clauseSchema = z.object({
  id: z.string(),
  kind: z.enum(["covers", "excludes", "condition"]),
  text: z.string(),
});
export type Clause = z.infer<typeof clauseSchema>;

export const policySchema = z.object({
  policyNumber: z.string(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  limitCents: cents,
  deductibleCents: cents,
  /** Wind and hail have their own, higher deductible. */
  windDeductibleCents: cents,
  clauses: z.array(clauseSchema),
  payoutAccount: z.string(),
});
export type Policy = z.infer<typeof policySchema>;

export const letterDraftSchema = z.object({ draftId: z.string(), claimId: z.string() });

export const paymentSchema = z.object({
  paymentId: z.string(),
  claimId: z.string(),
  amountCents: cents,
  /** True when this key was paid before and the first receipt is being returned again. */
  repeated: z.boolean(),
});
export type Payment = z.infer<typeof paymentSchema>;
