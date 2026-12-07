import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, readJson, route } from "@/lib/server/http";
import { createKendaraan, listKendaraan } from "@/lib/server/services/kendaraan";

export async function GET() {
  return route(async () => ({ items: await listKendaraan(await requireRole("admin")) }));
}

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    return createKendaraan(actor, await readJson(request));
  }, 201);
}
