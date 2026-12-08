import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, parseId, readJson, route } from "@/lib/server/http";
import { deleteKendaraan, updateKendaraan } from "@/lib/server/services/kendaraan";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const { id } = await params;
    return updateKendaraan(actor, parseId(id), await readJson(request));
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const { id } = await params;
    await deleteKendaraan(actor, parseId(id));
    return { ok: true };
  });
}
