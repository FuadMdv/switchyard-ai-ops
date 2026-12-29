"use client";

import { LogOut } from "lucide-react";
import type { Person } from "@/lib/types";
import { useSend } from "./use-send";

export function SignOut({ person }: { person: Person }) {
  const { send, isSending } = useSend();
  const signOut = async () => void ((await send("/api/sign-out")) && window.location.replace("/sign-in"));
  return (
    <button className="person" onClick={signOut} disabled={isSending} aria-label={`Sign out ${person.name}`}>
      <i>{person.name.split(" ").map(([letter]) => letter).join("")}</i>
      <span><b>{person.name}</b><small>Sign out</small></span>
      <LogOut />
    </button>
  );
}
