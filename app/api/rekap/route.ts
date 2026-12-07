import { requireRole } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { getRekap } from "@/lib/server/services/rekap";

export async function GET(request: Request) {
  return route(async () => {
    const actor = await requireRole("owner");
    const url = new URL(request.url);
    const input = Object.fromEntries(url.searchParams.entries());
    return getRekap(actor, input);
  });
}
