import { decisionSchema } from "@/server/requests";
import { readBody, respondAndSave } from "@/server/respond";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respondAndSave(async ({ service, person }) => service.decide(person, (await params).id, await readBody(request, decisionSchema)));
