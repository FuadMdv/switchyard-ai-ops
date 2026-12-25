"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** Posts to our API, then loads the page's data again. A refusal comes back as a sentence to show. */
export function useSend() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPosting, setPosting] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();

  async function send<T = unknown>(path: string, body: unknown = {}): Promise<T | null> {
    setPosting(true);
    setError(null);
    try {
      const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.message);
      startRefresh(() => router.refresh());
      return answer;
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : "Could not reach the server.");
      return null;
    } finally {
      setPosting(false);
    }
  }

  return { send, error, isSending: isPosting || isRefreshing };
}
