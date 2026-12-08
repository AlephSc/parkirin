import { requireRole } from "@/lib/server/auth";
import { listLog } from "@/lib/server/services/log";
import { listUsers } from "@/lib/server/services/users";
import PageHeader from "@/app/components/PageHeader";
import LogPanel from "./LogPanel";

export const metadata = { title: "Log Aktivitas" };

export default async function AdminLogPage() {
  const actor = await requireRole("admin");
  const [initial, users] = await Promise.all([
    listLog(actor, { page: 1, limit: 15 }),
    listUsers(actor),
  ]);

  return (
    <>
      <PageHeader
        title="Log aktivitas"
        description="Semua aksi penting — login, CRUD data induk, dan transaksi — tercatat dengan waktu Jakarta. Gunakan filter untuk menelusuri kejadian tertentu."
      />
      <LogPanel initial={initial} users={users} />
    </>
  );
}
