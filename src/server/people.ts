import type { Db } from "@/lib/shared-state";
import type { Person } from "@/lib/types";

const EXAMPLE_PEOPLE: Person[] = [
  { id: "renata", name: "Renata Okafor", title: "Claims operations", role: "operator" },
  { id: "theo", name: "Theo Lindqvist", title: "Claims operations", role: "operator" },
  { id: "marisol", name: "Marisol Vega", title: "Claims manager", role: "approver" },
  { id: "graham", name: "Graham Pike", title: "Head of claims", role: "approver" },
  { id: "june", name: "June Abbott", title: "Internal audit", role: "viewer" },
];

/** The example people, or the company's own once `loadPeople` has run. */
export let people = EXAMPLE_PEOPLE;

/** Runs with every signed-in request, so a new role counts at once. */
export async function loadPeople(db: Db) {
  people = (await db.query("select id, name, title, role from people order by name")) as Person[];
}

/** Graham asked for none of the payments that wait, so Graham may decide them all. */
export const DEFAULT_PERSON = "graham";

export function personById(id: string) {
  return people.find((person) => person.id === id) ?? null;
}

/** Workers and "system" have no name on file, so their id is shown. */
export const nameOf = (id: string | null) => (id === null ? null : (personById(id)?.name ?? id));
