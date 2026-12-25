import { respond } from "@/server/respond";
import { queueView } from "@/server/views/queue";

export const GET = () => respond(({ platform }) => queueView(platform));
