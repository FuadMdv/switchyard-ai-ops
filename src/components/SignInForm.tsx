"use client";

import { TrainTrack } from "lucide-react";
import type { FormEvent } from "react";
import { useSend } from "./use-send";

export function SignInForm() {
  const { send, error, isSending } = useSend();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    // A full load, so nothing seen by the person before stays in this tab.
    if (await send("/api/sign-in", { email, password })) window.location.replace("/");
  }

  return (
    <form className="sign-in-form" onSubmit={submit}>
      <h1><TrainTrack />Switchyard</h1>
      <label>Email<input className="input" name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label>Password<input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="bad" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={isSending}>Sign in</button>
    </form>
  );
}
