import { respond } from "@/server/respond";
import { overview } from "@/server/views/overview";

export const GET = () => respond(({ platform }) => overview(platform));
