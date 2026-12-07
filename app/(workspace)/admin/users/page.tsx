import { requireRole } from "@/lib/server/auth";
import { listUsers } from "@/lib/server/services/users";
import PageHeader from "@/app/components/PageHeader";
import UsersManager from "./UsersManager";

export const metadata = { title: "Kelola User" };

export default async function AdminUsersPage() {
  const actor = await requireRole("admin");
  const items = await listUsers(actor);

  return (
    <>
      <PageHeader
        title="User & hak akses"
        description="Tambah akun admin, petugas, atau owner. Kata sandi disimpan sebagai hash scrypt; user nonaktif langsung kehilangan sesi."
      />
      <UsersManager items={items} />
    </>
  );
}
