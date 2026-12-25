import { Refusal } from "@/lib/refusal";
import type { Person, Role } from "@/lib/types";

const RANK: Record<Role, number> = { viewer: 0, operator: 1, approver: 2 };

/** Each role can do what the ones before it can. */
export const hasRole = (person: Person, role: Role) => RANK[person.role] >= RANK[role];

export function requireRole(person: Person, role: Role) {
  if (!hasRole(person, role)) throw new Refusal(403, `This needs the ${role} role.`);
}
