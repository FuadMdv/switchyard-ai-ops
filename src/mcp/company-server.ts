import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { ToolFailure, type CompanyRecords, type OpenRecords } from "./company-records";
import { claimSchema, letterDraftSchema, paymentSchema, policySchema } from "./company-schemas";

/** Lets tests and the example data break a call before it happens, or lose the reply after it happened. */
export type CallHooks = {
  before?(tool: string, args: Record<string, unknown>): void;
  after?(tool: string, args: Record<string, unknown>): void;
};

const claimId = z.string().regex(/^PB-\d{4}$/, "A claim number looks like PB-4401");
const idempotencyKey = z.string().min(8).max(120).describe("Repeat the same key to retry without doing the work twice");

export function createCompanyServer(company: CompanyRecords | OpenRecords, hooks: CallHooks = {}) {
  const open: OpenRecords = typeof company === "function" ? company : async (work) => work(company);
  const server = new McpServer({ name: "pellbrook-claims", version: "1.0.0" });

  async function answer(
    tool: string,
    args: Record<string, unknown>,
    work: (records: CompanyRecords) => Record<string, unknown>,
  ): Promise<CallToolResult> {
    try {
      hooks.before?.(tool, args);
      const structuredContent = await open(work);
      hooks.after?.(tool, args);
      return { structuredContent, content: [{ type: "text", text: JSON.stringify(structuredContent) }] };
    } catch (error) {
      if (!(error instanceof ToolFailure)) throw error;
      const { code, message, retryable } = error;
      return { isError: true, content: [{ type: "text", text: JSON.stringify({ code, message, retryable }) }] };
    }
  }

  server.registerTool(
    "look_up_claim",
    {
      title: "Look up a claim",
      description: "Returns a claim: the customer's notice, the repair estimate and what an adjuster has confirmed.",
      inputSchema: { claimId },
      outputSchema: claimSchema,
      annotations: { readOnlyHint: true },
    },
    (args) => answer("look_up_claim", args, (records) => records.claim(args.claimId)),
  );

  server.registerTool(
    "look_up_policy",
    {
      title: "Look up a policy",
      description: "Returns a policy: its dates, limit, deductibles and clauses.",
      inputSchema: { policyNumber: z.string().regex(/^HO-\d{5}$/, "A policy number looks like HO-70112") },
      outputSchema: policySchema,
      annotations: { readOnlyHint: true },
    },
    (args) => answer("look_up_policy", args, (records) => records.policy(args.policyNumber)),
  );

  server.registerTool(
    "draft_letter",
    {
      title: "Save a letter draft",
      description: "Saves a letter to the customer as a draft on the claim. Nothing is sent.",
      inputSchema: {
        claimId,
        subject: z.string().min(3).max(150),
        body: z.string().min(20).max(4000).describe("Write {{customer}} where the customer's name belongs"),
        idempotencyKey,
      },
      outputSchema: letterDraftSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    (args) => answer("draft_letter", args, (records) => records.draftLetter(args)),
  );

  server.registerTool(
    "issue_payment",
    {
      title: "Pay a claim",
      description: "Pays the policyholder of a claim. The money leaves at once.",
      inputSchema: {
        claimId,
        amountCents: z.number().int().positive().max(100_000_000),
        reason: z.string().min(3).max(300),
        idempotencyKey,
      },
      outputSchema: paymentSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    (args) => answer("issue_payment", args, (records) => records.issuePayment(args)),
  );

  return server;
}
