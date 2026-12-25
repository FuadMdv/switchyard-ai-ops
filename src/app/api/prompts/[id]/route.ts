import { promptIdSchema } from "@/server/requests";
import { respond } from "@/server/respond";
import { promptDetail } from "@/server/views/prompts";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async ({ platform }) => promptDetail(platform, promptIdSchema.parse((await params).id)));
