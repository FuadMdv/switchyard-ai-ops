import { answer } from "@/server/respond";
import { closeSession } from "@/server/session";

export const POST = () =>
  answer(async () => {
    await closeSession();
    return { ok: true };
  });
