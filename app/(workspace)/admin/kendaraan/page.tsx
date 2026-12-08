import { requireRole } from "@/lib/server/auth";
import { listKendaraan } from "@/lib/server/services/kendaraan";
import PageHeader from "@/app/components/PageHeader";
import KendaraanManager from "./KendaraanManager";

export const metadata = { title: "Kelola Kendaraan" };

export default async function AdminKendaraanPage() {
  const actor = await requireRole("admin");
  const items = await listKendaraan(actor);

  return (
    <>
      <PageHeader
        title="Data kendaraan"
        description="Data induk kendaraan yang sering masuk. Petugas juga dapat mendaftarkan kendaraan baru langsung dari form transaksi."
      />
      <KendaraanManager items={items} />
    </>
  );
}
