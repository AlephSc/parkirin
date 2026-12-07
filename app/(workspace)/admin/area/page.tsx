import { requireRole } from "@/lib/server/auth";
import { listArea } from "@/lib/server/services/area";
import PageHeader from "@/app/components/PageHeader";
import AreaManager from "./AreaManager";

export const metadata = { title: "Kelola Area Parkir" };

export default async function AdminAreaPage() {
  const actor = await requireRole("admin");
  const items = await listArea(actor);

  return (
    <>
      <PageHeader
        title="Area parkir"
        description="Atur kapasitas tiap area. Jumlah terisi bertambah otomatis saat kendaraan masuk dan berkurang saat keluar; koreksi manual hanya untuk kondisi darurat."
      />
      <AreaManager items={items} />
    </>
  );
}
