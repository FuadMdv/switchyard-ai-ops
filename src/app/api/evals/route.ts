import { evalSchema } from "@/server/requests";
import { readBody, respondAndSave } from "@/server/respond";

export const POST = (request: Request) =>
  respondAndSave(async ({ service, person }) => {
    const { promptId, version, model } = await readBody(request, evalSchema);
    return service.runEval(person, promptId, { version, model });
  });
