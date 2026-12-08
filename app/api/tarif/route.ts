import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, readJson, route } from "@/lib/server/http";
import { createTarif, listTarif } from "@/lib/server/services/tarif";

export async function GET() {
  return route(async () => ({ items: await listTarif(await requireRole("admin")) }));
}

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    return createTarif(actor, await readJson(request));
  }, 201);
}
