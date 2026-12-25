import { respond } from "@/server/respond";
import { approvalsView } from "@/server/views/approvals";

export const GET = () => respond(({ platform, person }) => approvalsView(platform, person));
