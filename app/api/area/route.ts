import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, readJson, route } from "@/lib/server/http";
import { createArea, listArea } from "@/lib/server/services/area";

export async function GET() {
  return route(async () => ({ items: await listArea(await requireRole("admin")) }));
}

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    return createArea(actor, await readJson(request));
  }, 201);
}
