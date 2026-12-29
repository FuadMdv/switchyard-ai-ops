import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { companyDatabase } from "@/lib/company-database";
import { Refusal } from "@/lib/refusal";
import type { Person } from "@/lib/types";
import { endSession, personIdOf, SESSION_HOURS, signIn } from "./accounts";
import { DEFAULT_PERSON, loadPeople, personById } from "./people";

/*
 * With a company database people sign in with an email and a password. The public demo has no accounts: there a cookie
 * names one of the example people, so that a visitor can try every role.
 */
const DEMO_COOKIE = "person";
const SESSION_COOKIE = "session";
const COOKIE = { httpOnly: true, sameSite: "lax", path: "/" } as const;

export const isDemo = () => companyDatabase() === null;

async function findPerson(): Promise<Person | null> {
  const jar = await cookies();
  const db = companyDatabase();
  if (!db) return personById(jar.get(DEMO_COOKIE)?.value ?? DEFAULT_PERSON) ?? personById(DEFAULT_PERSON);
  const token = jar.get(SESSION_COOKIE)?.value;
  const id = token && (await personIdOf(db, token));
  if (!id) return null;
  await loadPeople(db);
  return personById(id);
}

/** For pages. Every page calls it: a layout alone does not protect the pages under it. */
export async function currentPerson(): Promise<Person> {
  return (await findPerson()) ?? redirect("/sign-in");
}

/** For routes. */
export async function requirePerson(): Promise<Person> {
  const person = await findPerson();
  if (!person) throw new Refusal(401, "Sign in first.");
  return person;
}

/** Only in the demo. */
export async function switchPerson(id: string) {
  const person = isDemo() ? personById(id) : null;
  if (person) (await cookies()).set(DEMO_COOKIE, id, COOKIE);
  return person;
}

export async function openSession(email: string, password: string) {
  const db = companyDatabase();
  if (!db) throw new Refusal(404, "The demo has no accounts.");
  const secure = process.env.NODE_ENV === "production";
  (await cookies()).set(SESSION_COOKIE, await signIn(db, email, password), { ...COOKIE, secure, maxAge: SESSION_HOURS * 3600 });
}

export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const db = companyDatabase();
  if (db && token) await endSession(db, token);
  jar.delete(SESSION_COOKIE);
}
