import { Hammer, Inbox, Mail, ShieldCheck } from "lucide-react";
import type { WorkflowId } from "@/lib/types";

const ICONS = { "claim-intake": Inbox, "coverage-check": ShieldCheck, "estimate-review": Hammer, "customer-update": Mail } satisfies Record<WorkflowId, unknown>;

/** The same mark for a process on every page. */
export function ProcessIcon({ id }: { id: WorkflowId }) {
  const Icon = ICONS[id];
  return <Icon aria-hidden />;
}
