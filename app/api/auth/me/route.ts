import { getSessionUser } from "@/lib/server/auth";
import { route } from "@/lib/server/http";

export async function GET() {
  return route(async () => {
    const user = await getSessionUser();
    if (!user) return Response.json({ user: null }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return { user };
  });
}
