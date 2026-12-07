"use client";

import CrudManager, { type CrudField } from "@/app/components/CrudManager";
import { AktifBadge, RoleBadge } from "@/app/components/Badges";
import type { UserRow } from "@/lib/types";

const fields: CrudField[] = [
  {
    name: "nama_lengkap",
    label: "Nama lengkap",
    type: "text",
    required: true,
    placeholder: "Contoh: Siti Rahma",
    maxLength: 50,
  },
  {
    name: "username",
    label: "Username",
    type: "text",
    required: true,
    placeholder: "contoh: siti.rahma",
    hint: "3–50 karakter: huruf kecil, angka, titik, garis bawah, atau strip.",
    maxLength: 50,
  },
  {
    name: "password",
    label: "Kata sandi",
    type: "password",
    required: true,
    placeholder: "Minimal 6 karakter",
    hint: "Disimpan sebagai hash scrypt, bukan teks biasa.",
  },
  {
    name: "role",
    label: "Peran",
    type: "select",
    required: true,
    defaultValue: "petugas",
    options: [
      { value: "admin", label: "Admin" },
      { value: "petugas", label: "Petugas" },
      { value: "owner", label: "Owner" },
    ],
  },
  {
    name: "status_aktif",
    label: "Akun aktif (bisa masuk)",
    type: "checkbox",
    defaultValue: true,
    full: true,
  },
];

export default function UsersManager({ items }: { items: UserRow[] }) {
  return (
    <CrudManager<UserRow>
      title="Daftar user"
      description={`${items.length} akun terdaftar. Nonaktifkan akun yang tidak dipakai, jangan hapus bila punya riwayat.`}
      endpoint="/api/users"
      idKey="id"
      items={items}
      fields={fields}
      createLabel="Tambah user"
      labelOf={(row) => row.nama_lengkap}
      searchText={(row) => `${row.nama_lengkap} ${row.username} ${row.role}`}
      emptyTitle="Belum ada user"
      emptyDescription="Tambahkan akun admin, petugas, atau owner lewat tombol di atas."
      deleteDescription="User dengan riwayat transaksi tidak dapat dihapus. Nonaktifkan akun bila tidak dipakai lagi."
      columns={[
        {
          key: "nama",
          label: "Nama & username",
          render: (row) => (
            <>
              <span>{row.nama_lengkap}</span>
              <span className="sub">@{row.username}</span>
            </>
          ),
        },
        { key: "role", label: "Peran", render: (row) => <RoleBadge role={row.role} /> },
        { key: "aktif", label: "Status", render: (row) => <AktifBadge aktif={row.status_aktif} /> },
      ]}
    />
  );
}
