import { compareSchema, promptIdSchema } from "@/server/requests";
import { readQuery, respond } from "@/server/respond";
import { comparisonView } from "@/server/views/prompts";

export const GET = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async ({ platform }) => {
    const { before, after } = readQuery(request, compareSchema);
    return comparisonView(platform, promptIdSchema.parse((await params).id), before, after);
  });
