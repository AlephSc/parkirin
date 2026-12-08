import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, parseId, route } from "@/lib/server/http";
import { createKeluar } from "@/lib/server/services/transaksi";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("petugas");
    const { id } = await params;
    return createKeluar(actor, parseId(id));
  });
}
