import { redact } from "@/lib/redact";
import type { EventType } from "@/lib/types";
import type { NewEvent } from "@/store/store";

type Where = { stepId?: string | null; attempt?: number | null };

/** The only way to make a history line. Its data is always redacted. */
export const logEvent = (
  at: string,
  actor: string,
  type: EventType,
  { stepId = null, attempt = null }: Where = {},
  data: Record<string, unknown> = {},
): NewEvent => ({ at, actor, type, stepId, attempt, data: redact(data) });
