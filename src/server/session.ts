import { cookies } from "next/headers";
import type { Person } from "@/lib/types";
import { DEFAULT_PERSON, personById } from "./people";

const COOKIE = "person";

/** A stand-in for sign-in: the cookie names one of the example people. Replace with real sign-in before real use. */
export async function currentPerson(): Promise<Person> {
  const id = (await cookies()).get(COOKIE)?.value ?? DEFAULT_PERSON;
  return personById(id) ?? personById(DEFAULT_PERSON)!;
}

export async function switchPerson(id: string) {
  const person = personById(id);
  if (person) (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
  return person;
}
