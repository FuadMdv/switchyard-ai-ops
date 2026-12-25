import { respondAndSave } from "@/server/respond";

/** Does the work that is due. A real deployment would call this from a scheduler. */
export const POST = () => respondAndSave(({ service, person }) => service.tick(person));
