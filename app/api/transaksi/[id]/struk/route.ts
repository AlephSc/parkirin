import { requireRole } from "@/lib/server/auth";
import { parseId, route } from "@/lib/server/http";
import { getStruk } from "@/lib/server/services/transaksi";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  return route(async () => {
    const actor = await requireRole("petugas");
    const { id } = await params;
    return { struk: await getStruk(actor, parseId(id)) };
  });
}
