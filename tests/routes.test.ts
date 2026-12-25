import { beforeEach, describe, expect, it, vi } from "vitest";

const cookie = vi.hoisted(() => ({ person: "marisol" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: cookie.person }), set: (_name: string, id: string) => void (cookie.person = id) }),
}));

import { POST as decide } from "@/app/api/approvals/[id]/decision/route";
import { GET as approvals } from "@/app/api/approvals/route";
import { POST as release } from "@/app/api/prompts/[id]/releases/route";
import { POST as act } from "@/app/api/runs/[id]/actions/route";
import { GET as run } from "@/app/api/runs/[id]/route";
import { GET as runs, POST as start } from "@/app/api/runs/route";
import { POST as switchTo } from "@/app/api/session/route";

vi.stubEnv("ANTHROPIC_API_KEY", "");

const at = (id: string) => ({ params: Promise.resolve({ id }) });
const get = (path = "") => new Request(`http://localhost/${path}`);
const post = (body: unknown) => new Request("http://localhost/", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

beforeEach(() => void (cookie.person = "marisol"));

describe("routes", () => {
  it("answer with the status that fits", async () => {
    expect((await runs(get("?workflow=claim-intake"))).status).toBe(200);
    expect((await runs(get("?workflow=nonsense"))).status).toBe(422);
    expect((await run(get(), at("RUN-9999"))).status).toBe(404);
    expect((await start(post("not json"))).status).toBe(400);
    expect((await start(post({ workflowId: "claim-intake", claimId: "PB-4401", by: "graham" }))).status).toBe(422);
    expect((await start(post({ workflowId: "claim-intake", claimId: "PB-0000" }))).status).toBe(404);
    expect((await act(post({ action: "cancel", reason: "" }), at("RUN-1001"))).status).toBe(422);
    expect((await release(post({ kind: "rollback", reason: "A reason" }), at("nonsense"))).status).toBe(422);
  });

  it("take the person from the session, never from the body", async () => {
    const { pending } = await (await approvals()).json();
    const [{ id, actionHash }] = pending;
    const body = { decision: "approve", actionHash, note: "Looks right" };
    await switchTo(post({ personId: "june" }));
    expect((await decide(post(body), at(id))).status).toBe(403);
    expect((await start(post({ workflowId: "claim-intake", claimId: "PB-4401" }))).status).toBe(403);
    expect((await switchTo(post({ personId: "nobody" }))).status).toBe(404);
    expect(cookie.person).toBe("june");
  });
});
