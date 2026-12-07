import { requireRole } from "@/lib/server/auth";
import { listAreaPublik } from "@/lib/server/services/area";
import { listKendaraanUntukPetugas } from "@/lib/server/services/kendaraan";
import { listTransaksiPetugas } from "@/lib/server/services/transaksi";
import PageHeader from "@/app/components/PageHeader";
import TransaksiPanel from "./TransaksiPanel";

export const metadata = { title: "Transaksi Parkir" };

export default async function PetugasTransaksiPage() {
  const actor = await requireRole("petugas");
  const [areas, kendaraan, data] = await Promise.all([
    listAreaPublik(),
    listKendaraanUntukPetugas(),
    listTransaksiPetugas(actor, { page: 1, limit: 100 }),
  ]);

  return (
    <>
      <PageHeader
        title="Transaksi parkir"
        description="Catat kendaraan masuk, proses kendaraan keluar, lalu cetak struk. Kapasitas area diperbarui otomatis dalam satu transaksi database."
      />
      <TransaksiPanel areas={areas} kendaraan={kendaraan} data={data} />
    </>
  );
}
