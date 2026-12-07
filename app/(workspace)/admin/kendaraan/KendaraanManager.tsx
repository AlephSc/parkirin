"use client";

import CrudManager, { type CrudField } from "@/app/components/CrudManager";
import type { KendaraanRow } from "@/lib/types";

const fields: CrudField[] = [
  {
    name: "plat_nomor",
    label: "Plat nomor",
    type: "text",
    required: true,
    placeholder: "Contoh: B 1234 XYZ",
    hint: "Huruf, angka, dan spasi. Otomatis diubah ke huruf besar.",
    maxLength: 15,
  },
  {
    name: "jenis_kendaraan",
    label: "Jenis kendaraan",
    type: "select",
    required: true,
    defaultValue: "mobil",
    options: [
      { value: "motor", label: "Motor" },
      { value: "mobil", label: "Mobil" },
      { value: "lainnya", label: "Lainnya" },
    ],
  },
  { name: "warna", label: "Warna", type: "text", placeholder: "Contoh: Hitam", maxLength: 20 },
  { name: "pemilik", label: "Pemilik", type: "text", placeholder: "Nama pemilik (opsional)", maxLength: 100 },
];

export default function KendaraanManager({ items }: { items: KendaraanRow[] }) {
  return (
    <CrudManager<KendaraanRow>
      title="Daftar kendaraan"
      description="Kendaraan terdaftar memudahkan petugas mencatat transaksi berulang. Plat nomor harus unik."
      endpoint="/api/kendaraan"
      idKey="id_kendaraan"
      items={items}
      fields={fields}
      createLabel="Tambah kendaraan"
      labelOf={(row) => row.plat_nomor}
      searchText={(row) => `${row.plat_nomor} ${row.jenis_kendaraan} ${row.pemilik ?? ""} ${row.warna ?? ""}`}
      emptyTitle="Belum ada kendaraan"
      emptyDescription="Tambahkan kendaraan atau biarkan petugas mendaftarkannya saat transaksi masuk."
      deleteDescription="Kendaraan dengan riwayat transaksi tidak dapat dihapus."
      columns={[
        {
          key: "plat",
          label: "Plat nomor",
          render: (row) => (
            <>
              <span className="mono">{row.plat_nomor}</span>
              <span className="sub">{row.pemilik || "Pemilik belum dicatat"}</span>
            </>
          ),
        },
        {
          key: "jenis",
          label: "Jenis",
          render: (row) => <span style={{ textTransform: "capitalize" }}>{row.jenis_kendaraan}</span>,
        },
        { key: "warna", label: "Warna", render: (row) => row.warna || "—" },
      ]}
    />
  );
}
