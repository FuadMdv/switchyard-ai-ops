import { respond } from "@/server/respond";
import { spendView } from "@/server/views/spend";

export const GET = () => respond(({ platform }) => spendView(platform));
