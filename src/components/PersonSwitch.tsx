"use client";

import { ChevronsUpDown } from "lucide-react";
import type { Person } from "@/lib/types";
import { useSend } from "./use-send";

/** A stand-in for sign-in, so every role can be tried. The real select lies invisibly over the name. */
export function PersonSwitch({ person, people }: { person: Person; people: Person[] }) {
  const { send, isSending } = useSend();
  return (
    <label className="person">
      <i>{person.name.split(" ").map(([letter]) => letter).join("")}</i>
      <span><b>{person.name}</b><small>{person.title}</small></span>
      <ChevronsUpDown />
      <select aria-label="Look at it as" value={person.id} disabled={isSending} onChange={(event) => send("/api/session", { personId: event.target.value })}>
        {people.map(({ id, name, role }) => <option key={id} value={id}>{name}, {role}</option>)}
      </select>
    </label>
  );
}
