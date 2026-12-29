import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { recordedProvider } from "@/ai/recorded";
import { recordings } from "@/ai/recordings";
import { NOW } from "@/lib/clock";
import { connect, type Db, type Query } from "@/lib/shared-state";
import { endSession, personIdOf, saveAccount, signIn } from "@/server/accounts";
import { claimsSystem, companyDeps } from "@/server/company";
import { people } from "@/server/people";
import { buildSeed } from "@/server/seed/build";
import { createService } from "@/server/service";
import { approvalsView } from "@/server/views/approvals";
import { homeView } from "@/server/views/home";
import { overview } from "@/server/views/overview";
import { fillTables } from "@/store/fill-tables";
import { workUntilIdle } from "@/engine/worker";
import { migrate } from "../scripts/database";
import { person } from "./support/engine";

/** PGlite, or an empty Postgres server when TEST_DATABASE_URL names one. CI runs both. */
async function openEmptyDatabase(): Promise<Db> {
  if (process.env.TEST_DATABASE_URL) {
    const db = connect(process.env.TEST_DATABASE_URL);
    await migrate(db, (sql) => db.query(sql));
    return db;
  }
  const pg = new PGlite();
  const on = (client: Pick<PGlite, "query">): Query => async (text, values) => (await client.query<Record<string, unknown>>(text, values)).rows;
  const db: Db = { query: on(pg), transaction: (work) => pg.transaction((tx) => work(on(tx as unknown as PGlite))) as Promise<never> };
  await migrate(db, (sql) => pg.exec(sql));
  return db;
}

const EMAIL = "marisol@pellbrook.example";
const PASSWORD = "a long test password";
let db: Db;
let deps: ReturnType<typeof companyDeps>;

beforeAll(async () => {
  db = await openEmptyDatabase();
  for (const { id, name, title, role } of people) {
    await db.query("insert into people (id, name, title, role) values ($1, $2, $3, $4)", [id, name, title, role]);
  }
  const { tables, books } = await buildSeed();
  await fillTables(db, tables, Date.now() - Date.parse(NOW));
  await claimsSystem(db)((records) => records.restore(books));
  deps = companyDeps(db, recordedProvider(recordings));
});

describe("the company's own tables", () => {
  it("get each migration once", async () => {
    expect(await migrate(db, async (sql) => { if (sql.includes("insert into applied_migrations")) throw new Error("ran again"); })).toEqual([]);
  });

  it("give the screens the same figures as the example", async () => {
    const { createPlatform } = await import("@/server/platform");
    const example = await createPlatform({ models: recordedProvider(recordings) });
    const [fromTables, fromMemory] = [await overview({ deps }), await overview(example)];
    expect(fromTables.totals).toEqual(fromMemory.totals);
    expect(fromTables.spentDollars).toBeCloseTo(fromMemory.spentDollars, 9);
    expect((await homeView({ deps }, person("graham"))).payments.map(({ amountCents }) => amountCents))
      .toEqual((await homeView(example, person("graham"))).payments.map(({ amountCents }) => amountCents));
  });

  it("carry an approved payment to its receipt, once", async () => {
    const receipts = () => claimsSystem(db)((records) => records.payments());
    const paidBefore = (await receipts()).length;
    const payment = (await approvalsView({ deps }, person("marisol"))).pending.find(({ canDecide }) => canDecide)!;
    const decided = await createService({ deps }).decide(person("marisol"), payment.id, { decision: "approve", actionHash: payment.actionHash, note: "Readings look right" });
    expect(decided.status).toBe("completed");
    expect(await receipts()).toHaveLength(paidBefore + 1);
    expect((await receipts()).at(-1)).toMatchObject({ amountCents: payment.amountCents });
  });

  it("let several workers share the queue without doing a step twice", async () => {
    const { startRun } = await import("@/engine/actions");
    await workUntilIdle(deps, "worker-0");
    const runs = await Promise.all(["PB-4401", "PB-4402", "PB-4403"].map((claimId) => startRun(deps, { workflowId: "claim-intake", claimId, by: "theo" })));
    await Promise.all(["worker-1", "worker-2", "worker-3"].map((name) => workUntilIdle(deps, name)));
    for (const { id } of runs) {
      const started = (await deps.store.events(id)).filter(({ type }) => type === "step_completed").map(({ stepId }) => stepId);
      expect(started.length).toBeGreaterThan(0);
      expect(new Set(started).size).toBe(started.length);
    }
  });
});

describe("sign-in", () => {
  beforeAll(() => saveAccount(db, "marisol", "Marisol@Pellbrook.example", PASSWORD));

  it("opens a session that ends", async () => {
    const token = await signIn(db, EMAIL, PASSWORD);
    expect(await personIdOf(db, token)).toBe("marisol");
    await endSession(db, token);
    expect(await personIdOf(db, token)).toBeNull();
  });

  it("does not accept an old session", async () => {
    const token = await signIn(db, EMAIL, PASSWORD);
    await db.query("update sessions set expires_at = now() - interval '1 minute'");
    expect(await personIdOf(db, token)).toBeNull();
  });

  it("keeps neither the password nor the token", async () => {
    const token = await signIn(db, EMAIL, PASSWORD);
    const saved = JSON.stringify([await db.query("select * from accounts"), await db.query("select * from sessions")]);
    expect(saved).not.toContain(PASSWORD);
    expect(saved).not.toContain(token);
  });

  it("gives the same answer to a wrong password and an unknown email", async () => {
    const refusal = { status: 401, message: "The email or the password is wrong." };
    await expect(signIn(db, EMAIL, "something else")).rejects.toMatchObject(refusal);
    await expect(signIn(db, "nobody@pellbrook.example", PASSWORD)).rejects.toMatchObject(refusal);
  });

  it("stops guessing after five wrong tries, also when they come at once, and opens again later", async () => {
    await saveAccount(db, "marisol", EMAIL, PASSWORD);
    const tries = await Promise.allSettled(Array.from({ length: 8 }, () => signIn(db, EMAIL, "something else")));
    expect(tries.filter((one) => one.status === "rejected" && one.reason.status === 401)).toHaveLength(5);
    await expect(signIn(db, EMAIL, PASSWORD)).rejects.toMatchObject({ status: 429 });
    await db.query("update accounts set locked_until = now() - interval '1 second'");
    expect(await signIn(db, EMAIL, PASSWORD)).toBeTruthy();
  });

  it("closes every session when the password changes", async () => {
    const token = await signIn(db, EMAIL, PASSWORD);
    await saveAccount(db, "marisol", EMAIL, `${PASSWORD} 2`);
    expect(await personIdOf(db, token)).toBeNull();
    await expect(saveAccount(db, "marisol", EMAIL, "short")).rejects.toMatchObject({ status: 422 });
  });
});

describe("the app with a company database", () => {
  it("lets nobody in without a session, and has no switch between people", async () => {
    const jar = new Map<string, string>([["person", "graham"]]);
    vi.doMock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined, set: (name: string, value: string) => void jar.set(name, value), delete: (name: string) => void jar.delete(name) }) }));
    vi.doMock("@/lib/company-database", () => ({ companyDatabase: () => db }));
    vi.resetModules();
    const { GET } = await import("@/app/api/runs/route");
    const { POST: signInRoute } = await import("@/app/api/sign-in/route");
    const { POST: switchTo } = await import("@/app/api/session/route");
    const post = (body: unknown) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });

    expect((await GET(new Request("http://localhost/"))).status).toBe(401);
    await saveAccount(db, "june", "june@pellbrook.example", PASSWORD);
    expect((await signInRoute(post({ email: "june@pellbrook.example", password: PASSWORD }))).status).toBe(200);
    expect((await GET(new Request("http://localhost/"))).status).toBe(200);
    expect((await switchTo(post({ personId: "graham" }))).status).toBe(404);
  });
});
