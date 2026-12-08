import { requireRole } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { listLog } from "@/lib/server/services/log";

export async function GET(request: Request) {
  return route(async () => {
    const actor = await requireRole("admin");
    const url = new URL(request.url);
    const input = Object.fromEntries(url.searchParams.entries());
    // Dukung nama parameter spec (idUser) sekaligus snake_case internal.
    if (input.idUser && !input.id_user) input.id_user = input.idUser;
    return listLog(actor, input);
  });
}
