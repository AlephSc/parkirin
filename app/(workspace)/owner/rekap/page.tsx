import { requireRole } from "@/lib/server/auth";
import { getRekap } from "@/lib/server/services/rekap";
import PageHeader from "@/app/components/PageHeader";
import RekapPanel from "./RekapPanel";

export const metadata = { title: "Rekap Transaksi" };

export default async function OwnerRekapPage() {
  const actor = await requireRole("owner");
  const initial = await getRekap(actor, { page: 1, limit: 10 });

  return (
    <>
      <PageHeader
        title="Rekap transaksi"
        description="Pilih rentang tanggal harian, bulanan, atau kustom. Ringkasan, tren, dan rincian dihitung dari transaksi yang sudah selesai."
      />
      <RekapPanel initial={initial} />
    </>
  );
}
