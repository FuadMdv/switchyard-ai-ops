import { respond } from "@/server/respond";
import { workflowsView } from "@/server/views/workflows";

export const GET = () => respond(({ platform }) => workflowsView(platform));
