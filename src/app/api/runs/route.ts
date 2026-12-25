import { runFilterSchema, startRunSchema } from "@/server/requests";
import { readBody, readQuery, respond, respondAndSave } from "@/server/respond";
import { listRuns } from "@/server/views/runs";

export const GET = (request: Request) => respond(async ({ platform }) => listRuns(platform, readQuery(request, runFilterSchema)));

export const POST = (request: Request) =>
  respondAndSave(async ({ service, person }) => service.startRun(person, await readBody(request, startRunSchema)));
