import { newVersionSchema, promptIdSchema } from "@/server/requests";
import { readBody, respondAndSave } from "@/server/respond";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respondAndSave(async ({ service, person }) =>
    service.addPromptVersion(person, promptIdSchema.parse((await params).id), await readBody(request, newVersionSchema)),
  );
