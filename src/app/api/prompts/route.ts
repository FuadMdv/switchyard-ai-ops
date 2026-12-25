import { respond } from "@/server/respond";
import { promptsView } from "@/server/views/prompts";

export const GET = () => respond(({ platform }) => promptsView(platform));
