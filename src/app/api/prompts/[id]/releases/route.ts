import { promptIdSchema, releaseSchema } from "@/server/requests";
import { readBody, respondAndSave } from "@/server/respond";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respondAndSave(async ({ service, person }) => {
    const promptId = promptIdSchema.parse((await params).id);
    const body = await readBody(request, releaseSchema);
    if (body.kind === "rollback") return service.rollBack(person, promptId, body.reason);
    const { version, model, reason } = body;
    return service.promote(person, promptId, { version, model }, reason);
  });
