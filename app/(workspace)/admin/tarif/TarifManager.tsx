"use client";

import CrudManager, { type CrudField } from "@/app/components/CrudManager";
import { formatRupiah } from "@/lib/format";
import type { TarifRow } from "@/lib/types";

const fields: CrudField[] = [
  {
    name: "jenis_kendaraan",
    label: "Jenis kendaraan",
    type: "select",
    required: true,
    defaultValue: "motor",
    options: [
      { value: "motor", label: "Motor" },
      { value: "mobil", label: "Mobil" },
      { value: "lainnya", label: "Lainnya" },
    ],
  },
  {
    name: "tarif_per_jam",
    label: "Tarif per jam (Rp)",
    type: "number",
    required: true,
    min: 0,
    step: 500,
    placeholder: "5000",
  },
];

export default function TarifManager({ items }: { items: TarifRow[] }) {
  return (
    <CrudManager<TarifRow>
      title="Tarif parkir"
      description="Satu tarif per jenis kendaraan. Tarif yang sudah dipakai transaksi tidak dapat dihapus."
      endpoint="/api/tarif"
      idKey="id_tarif"
      items={items}
      fields={fields}
      createLabel="Tambah tarif"
      labelOf={(row) => `tarif ${row.jenis_kendaraan}`}
      searchText={(row) => row.jenis_kendaraan}
      emptyTitle="Belum ada tarif"
      emptyDescription="Buat tarif motor, mobil, dan lainnya agar petugas dapat mencatat transaksi."
      deleteDescription="Tarif yang sudah dipakai transaksi tidak dapat dihapus; ubah nilainya bila perlu."
      columns={[
        {
          key: "jenis",
          label: "Jenis kendaraan",
          render: (row) => <span style={{ textTransform: "capitalize" }}>{row.jenis_kendaraan}</span>,
        },
        { key: "tarif", label: "Tarif per jam", align: "right", render: (row) => <strong>{formatRupiah(row.tarif_per_jam)}</strong> },
      ]}
    />
  );
}
