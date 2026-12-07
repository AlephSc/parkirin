import { requireRole } from "@/lib/server/auth";
import { listTarif } from "@/lib/server/services/tarif";
import PageHeader from "@/app/components/PageHeader";
import TarifManager from "./TarifManager";

export const metadata = { title: "Kelola Tarif" };

export default async function AdminTarifPage() {
  const actor = await requireRole("admin");
  const items = await listTarif(actor);

  return (
    <>
      <PageHeader
        title="Tarif parkir"
        description="Biaya dihitung per jam dengan pembulatan ke atas, minimal satu jam. Perubahan tarif hanya berlaku untuk transaksi baru."
      />
      <TarifManager items={items} />
    </>
  );
}
