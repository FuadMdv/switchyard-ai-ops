import { respond } from "@/server/respond";
import { runDetail } from "@/server/views/runs";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async ({ platform, person }) => runDetail(platform, person, (await params).id));
