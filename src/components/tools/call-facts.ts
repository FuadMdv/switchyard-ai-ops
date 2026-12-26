import { z } from "zod";
import { formatDollars } from "@/lib/format";
import { formatDay } from "@/lib/words";

type Fact = { label: string; value: string };
type CallFacts = { given: Fact[]; returned: Fact[] };

const dayOf = (date: string) => formatDay(`${date}T12:00:00Z`);

/** How each tool's saved call reads to a person. The history has already removed names, letters and accounts. */
const CALLS: Record<string, z.ZodType<CallFacts>> = {
  issue_payment: z
    .object({ input: z.object({ claimId: z.string(), amountCents: z.number(), reason: z.string() }), output: z.object({ paymentId: z.string() }) })
    .transform(({ input, output }) => ({
      given: [{ label: "Claim", value: input.claimId }, { label: "Amount", value: formatDollars(input.amountCents) }],
      returned: [{ label: "Payment", value: output.paymentId }],
    })),
  draft_letter: z
    .object({ input: z.object({ claimId: z.string(), body: z.string() }), output: z.object({ draftId: z.string() }) })
    .transform(({ input, output }) => ({
      given: [{ label: "Claim", value: input.claimId }, { label: "Letter", value: input.body.replace(/^\[text, (.+)\]$/, "$1") }],
      returned: [{ label: "Draft", value: output.draftId }],
    })),
  look_up_claim: z
    .object({ input: z.object({ claimId: z.string() }), output: z.object({ receivedOn: z.string(), policyNumber: z.string() }) })
    .transform(({ input, output }) => ({
      given: [{ label: "Claim", value: input.claimId }],
      returned: [{ label: "Received", value: dayOf(output.receivedOn) }, { label: "Policy", value: output.policyNumber }],
    })),
  look_up_policy: z
    .object({ input: z.object({ policyNumber: z.string() }), output: z.object({ limitCents: z.number(), deductibleCents: z.number() }) })
    .transform(({ input, output }) => ({
      given: [{ label: "Policy", value: input.policyNumber }],
      returned: [{ label: "Limit", value: formatDollars(output.limitCents) }, { label: "Deductible", value: formatDollars(output.deductibleCents) }],
    })),
};

/** Null for a tool that joined later and has no words here yet. */
export const callFacts = (tool: string, call: unknown): CallFacts | null => CALLS[tool]?.safeParse(call).data ?? null;
