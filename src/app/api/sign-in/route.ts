import { signInSchema } from "@/server/requests";
import { answer, readBody } from "@/server/respond";
import { openSession } from "@/server/session";

export const POST = (request: Request) =>
  answer(async () => {
    const { email, password } = await readBody(request, signInSchema);
    await openSession(email, password);
    return { ok: true };
  });
