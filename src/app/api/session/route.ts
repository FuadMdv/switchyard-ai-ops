import { Refusal } from "@/lib/refusal";
import { people } from "@/server/people";
import { sessionSchema } from "@/server/requests";
import { readBody, respond } from "@/server/respond";
import { switchPerson } from "@/server/session";

export const GET = () => respond(async ({ person }) => ({ person, people }));

export const POST = (request: Request) =>
  respond(async () => {
    const person = await switchPerson((await readBody(request, sessionSchema)).personId);
    if (!person) throw new Refusal(404, "There is no such person.");
    return { person, people };
  });
