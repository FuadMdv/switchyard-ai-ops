import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, describe, expect, it } from "vitest";
import { PermanentError, RetryableError } from "@/engine/errors";
import { manualClock } from "@/lib/clock";
import { createCompanyRecords, ToolFailure } from "@/mcp/company-records";
import { connectInProcess } from "@/mcp/in-process";
import { createToolGateway } from "@/mcp/tool-gateway";
import { claimFiles } from "@/server/seed/claims";
import { policies } from "@/server/seed/policies";

const records = () => createCompanyRecords(claimFiles, policies, manualClock("2026-12-23T15:00:00Z"));
const payment = { claimId: "PB-4401", amountCents: 1000, reason: "Repair" };
const pay = (args: Record<string, string | number> = payment, idempotencyKey = "run-1:pay") => ({ name: "issue_payment", args, allowed: ["issue_payment"], idempotencyKey });

describe("tools over MCP", () => {
  it("are discovered with their schemas", async () => {
    const tools = await connectInProcess(records()).list();
    expect(tools.map(({ name }) => name).sort()).toEqual(["draft_letter", "issue_payment", "look_up_claim", "look_up_policy"]);
    expect(tools.find(({ name }) => name === "issue_payment")!.annotations?.destructiveHint).toBe(true);
  });

  it("are refused when the workflow may not use them", async () => {
    const company = records();
    const gateway = connectInProcess(company);
    await expect(gateway.call({ ...pay(), allowed: ["look_up_claim"] })).rejects.toThrow("may not use");
    await expect(gateway.call({ ...pay(), name: "drop_table", allowed: ["drop_table"] })).rejects.toThrow("has no drop_table");
    expect(company.payments()).toEqual([]);
  });

  it("refuse wrong input before it leaves", async () => {
    const company = records();
    const gateway = connectInProcess(company);
    await expect(gateway.call(pay({ ...payment, amountCents: -5 }))).rejects.toBeInstanceOf(PermanentError);
    await expect(gateway.call(pay({ ...payment, claimId: "'; drop" }))).rejects.toThrow("wrong input");
    expect(company.payments()).toEqual([]);
  });

  it("pay once for one key, and refuse the key for another payment", async () => {
    const company = records();
    const gateway = connectInProcess(company);
    const [first, second] = [await gateway.call(pay()), await gateway.call(pay())];
    expect(second).toEqual({ ...first, repeated: true });
    await expect(gateway.call(pay({ ...payment, amountCents: 2000 }))).rejects.toThrow("already used");
    expect(company.payments()).toHaveLength(1);
  });

  it("never pay past the policy limit, even in parts", async () => {
    const gateway = connectInProcess(records());
    await gateway.call(pay({ ...payment, amountCents: 31_999_000 }, "run-1:pay"));
    await expect(gateway.call(pay({ ...payment, amountCents: 2000 }, "run-2:pay"))).rejects.toThrow("policy limit");
  });

  it("say which errors are worth another try", async () => {
    let retryable = true;
    const gateway = connectInProcess(records(), { before: () => { throw new ToolFailure("down", "Not available", retryable); } });
    await expect(gateway.call(pay())).rejects.toBeInstanceOf(RetryableError);
    retryable = false;
    await expect(gateway.call(pay())).rejects.toBeInstanceOf(PermanentError);
  });

  it("treat a server that does not start as temporary", async () => {
    const gateway = createToolGateway(() => Promise.reject(new Error("refused")));
    await expect(gateway.call(pay())).rejects.toBeInstanceOf(RetryableError);
  });

  it("fill in the customer's name on the company's side", async () => {
    const company = records();
    const args = { claimId: "PB-4401", subject: "Your repair", body: "Dear {{customer}}, the floor is next." };
    await connectInProcess(company).call({ name: "draft_letter", args, allowed: ["draft_letter"], idempotencyKey: "run-1:letter" });
    expect(company.letters()[0].body).toBe("Dear Colleen Marsh, the floor is next.");
  });
});

describe("the same server as a separate program", () => {
  const gateway = createToolGateway(async () => new StdioClientTransport({ command: "node_modules/.bin/tsx", args: ["src/mcp/stdio.ts"] }));
  afterAll(() => gateway.close());
  it("answers over stdin and stdout", async () => {
    const claim = await gateway.call({ name: "look_up_claim", args: { claimId: "PB-4401" }, allowed: ["look_up_claim"], idempotencyKey: "unused-key" });
    expect(claim).toMatchObject({ claimId: "PB-4401", cause: "water" });
  }, 60_000);
});
