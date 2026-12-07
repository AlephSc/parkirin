"use client";

import CrudManager, { type CrudField } from "@/app/components/CrudManager";
import type { AreaRow } from "@/lib/types";

const fields: CrudField[] = [
  {
    name: "nama_area",
    label: "Nama area",
    type: "text",
    required: true,
    placeholder: "Contoh: Area Motor",
    maxLength: 50,
  },
  {
    name: "kapasitas",
    label: "Kapasitas",
    type: "number",
    required: true,
    min: 1,
    max: 10000,
    defaultValue: 10,
    step: 1,
  },
  {
    name: "terisi",
    label: "Jumlah terisi",
    type: "number",
    required: true,
    min: 0,
    max: 10000,
    defaultValue: 0,
    step: 1,
    hint: "Sesuaikan dengan kendaraan yang benar-benar ada di area.",
  },
];

export default function AreaManager({ items }: { items: AreaRow[] }) {
  return (
    <CrudManager<AreaRow>
      title="Area parkir"
      description="Pantau kapasitas dan jumlah terisi. Area yang sudah dipakai transaksi tidak dapat dihapus."
      endpoint="/api/area"
      idKey="id_area"
      items={items}
      fields={fields}
      createLabel="Tambah area"
      labelOf={(row) => row.nama_area}
      searchText={(row) => row.nama_area}
      emptyTitle="Belum ada area"
      emptyDescription="Tambahkan area agar petugas dapat mencatat kendaraan masuk."
      deleteDescription="Area yang sudah dipakai transaksi tidak dapat dihapus."
      columns={[
        {
          key: "area",
          label: "Area",
          render: (row) => (
            <>
              <span>{row.nama_area}</span>
              <span className="sub">
                {row.terisi} dari {row.kapasitas} tempat terisi
              </span>
            </>
          ),
        },
        {
          key: "kapasitas",
          label: "Kapasitas",
          align: "right",
          render: (row) => {
            const persen = row.kapasitas > 0 ? Math.min(100, Math.round((row.terisi / row.kapasitas) * 100)) : 0;
            const penuh = row.terisi >= row.kapasitas;
            return (
              <div style={{ minWidth: 150 }}>
                <div className="meter" aria-hidden="true">
                  <span
                    style={{
                      width: `${persen}%`,
                      background: penuh ? "var(--danger)" : persen > 70 ? "var(--warn)" : "var(--accent)",
                    }}
                  />
                </div>
                <span className="sub">
                  {row.terisi}/{row.kapasitas} ({persen}%)
                </span>
              </div>
            );
          },
        },
        {
          key: "sisa",
          label: "Sisa",
          align: "right",
          render: (row) => (
            <span className={`badge ${row.terisi >= row.kapasitas ? "danger" : "ok"}`}>
              {row.terisi >= row.kapasitas ? "Penuh" : `${row.kapasitas - row.terisi} kosong`}
            </span>
          ),
        },
      ]}
    />
  );
}
