import { respond } from "@/server/respond";
import { toolsView } from "@/server/views/workflows";

export const GET = () => respond(({ platform }) => toolsView(platform));
