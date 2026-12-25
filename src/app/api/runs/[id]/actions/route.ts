import { runActionSchema } from "@/server/requests";
import { readBody, respondAndSave } from "@/server/respond";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respondAndSave(async ({ service, person }) => service.actOnRun(person, (await params).id, await readBody(request, runActionSchema)));
