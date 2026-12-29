import { z } from "zod";
import { Refusal } from "@/lib/refusal";
import type { Person } from "@/lib/types";
import { changePlatform, platform, type Platform } from "./platform";
import { createService } from "./service";
import { requirePerson } from "./session";

type Context = { person: Person; platform: Platform; service: ReturnType<typeof createService> };

type Action = (context: Context) => Promise<unknown>;

const run = async (action: Action, opened: Platform) =>
  action({ person: await requirePerson(), platform: opened, service: createService(opened) });

/** Runs a route that only reads, as the signed-in person. */
export const respond = (action: Action) => answer(async () => run(action, await platform()));

/** Runs a route that changes something. After an error nothing is saved. */
export const respondAndSave = (action: Action) => answer(() => changePlatform((opened) => run(action, opened)));

/** Turns refusals and bad input into answers a person can read. */
export async function answer(work: () => Promise<unknown>) {
  try {
    return Response.json(await work());
  } catch (error) {
    if (error instanceof Refusal) return Response.json({ message: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return Response.json({ message: error.issues[0].message }, { status: 422 });
    console.error(error);
    return Response.json({ message: "Something went wrong. Nothing was saved." }, { status: 500 });
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body = await request.json().catch(() => {
    throw new Refusal(400, "The request could not be read.");
  });
  return schema.parse(body);
}

export const readQuery = <T>(request: Request, schema: z.ZodType<T>): T =>
  schema.parse(Object.fromEntries(new URL(request.url).searchParams));
