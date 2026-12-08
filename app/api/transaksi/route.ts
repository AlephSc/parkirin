import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, pageParams, readJson, route } from "@/lib/server/http";
import { createMasuk, listTransaksiPetugas } from "@/lib/server/services/transaksi";
import type { StatusTransaksi } from "@/lib/types";

export async function GET(request: Request) {
  return route(async () => {
    const actor = await requireRole("petugas");
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status");
    const status: StatusTransaksi | null =
      statusParam === "masuk" || statusParam === "keluar" ? statusParam : null;
    const { page, limit } = pageParams(url.searchParams, 20, 100);
    return listTransaksiPetugas(actor, { status, page, limit });
  });
}

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("petugas");
    return createMasuk(actor, await readJson(request));
  }, 201);
}
