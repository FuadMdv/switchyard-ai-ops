import type { Clock } from "@/lib/clock";
import { fingerprint } from "@/lib/hash";
import type { Claim, Payment, Policy } from "./company-schemas";

/** A claim fills up over time. Each date says when that part became known, so a lookup never shows the future. */
export type ClaimFile = {
  claim: Claim;
  confirmedAt: string | null;
  estimateAt: string | null;
  updatesAt: string | null;
};

/** An error the tool server explains to its caller, including whether another try makes sense. */
export class ToolFailure extends Error {
  constructor(readonly code: string, message: string, readonly retryable = false) {
    super(message);
  }
}

type PaymentRequest = { claimId: string; amountCents: number; reason: string; idempotencyKey: string };
type LetterRequest = { claimId: string; subject: string; body: string; idempotencyKey: string };

const CUSTOMER_PLACEHOLDER = "{{customer}}";

export type CompanyBooks = {
  payments: Map<string, { requestHash: string; receipt: Payment }>;
  letters: Map<string, { draftId: string; claimId: string; subject: string; body: string }>;
};
export const emptyBooks = (): CompanyBooks => ({ payments: new Map(), letters: new Map() });

/** A small stand-in for the company's own claims system. Switchyard reaches it only through MCP. */
export function createCompanyRecords(files: ClaimFile[], policies: Policy[], clock: Clock, { payments, letters } = emptyBooks()) {

  function claim(claimId: string): Claim {
    const file = files.find((item) => item.claim.claimId === claimId);
    if (!file) throw new ToolFailure("not_found", `There is no claim ${claimId}`);
    const now = clock.now().toISOString();
    const isKnown = (since: string | null) => since !== null && since <= now;
    return {
      ...file.claim,
      ...(isKnown(file.confirmedAt) ? {} : { lossDate: null, cause: null }),
      ...(isKnown(file.estimateAt) ? {} : { estimate: null }),
      ...(isKnown(file.updatesAt) ? {} : { updates: [], nextStep: null }),
    };
  }

  function policy(policyNumber: string) {
    const found = policies.find((item) => item.policyNumber === policyNumber);
    if (!found) throw new ToolFailure("not_found", `There is no policy ${policyNumber}`);
    return found;
  }

  const paidOn = (claimId: string) =>
    [...payments.values()].reduce((sum, { receipt }) => sum + (receipt.claimId === claimId ? receipt.amountCents : 0), 0);

  return {
    claim,
    policy,

    draftLetter({ claimId, subject, body, idempotencyKey }: LetterRequest) {
      const { customerName } = claim(claimId);
      const existing = letters.get(idempotencyKey);
      if (existing) return { draftId: existing.draftId, claimId };
      const draft = {
        draftId: `letter-${letters.size + 1}`,
        claimId,
        subject,
        // The model never sees the name. It is filled in here, inside the claims system.
        body: body.replaceAll(CUSTOMER_PLACEHOLDER, customerName),
      };
      letters.set(idempotencyKey, draft);
      return { draftId: draft.draftId, claimId };
    },

    /** The same key always returns the first receipt. The same key with other details is refused. */
    issuePayment({ idempotencyKey, ...request }: PaymentRequest): Payment {
      const requestHash = fingerprint(request);
      const earlier = payments.get(idempotencyKey);
      if (earlier) {
        if (earlier.requestHash !== requestHash) {
          throw new ToolFailure("key_reused", "This payment key was already used for a different payment");
        }
        return { ...earlier.receipt, repeated: true };
      }
      const { claimId, amountCents } = request;
      const { limitCents } = policy(claim(claimId).policyNumber);
      if (paidOn(claimId) + amountCents > limitCents) {
        throw new ToolFailure("over_limit", "The payment would go over the policy limit");
      }
      const receipt = { paymentId: `pay-${payments.size + 1}`, claimId, amountCents, repeated: false };
      payments.set(idempotencyKey, { requestHash, receipt });
      return receipt;
    },

    /** Takes over the books of the example. */
    restore(books: CompanyBooks) {
      books.payments.forEach((payment, key) => payments.set(key, payment));
      books.letters.forEach((letter, key) => letters.set(key, letter));
    },

    payments: () => [...payments.values()].map(({ receipt }) => receipt),
    letters: () => [...letters.values()],
  };
}
export type CompanyRecords = ReturnType<typeof createCompanyRecords>;

/** Opens the records for one call. In a database this is one transaction. */
export type OpenRecords = <T>(work: (records: CompanyRecords) => T) => Promise<T>;
