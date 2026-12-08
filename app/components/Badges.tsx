import type { StatusTransaksi } from "@/lib/types";

export function BadgeStatus({ status }: { status: StatusTransaksi }) {
  return (
    <span className={`badge ${status === "masuk" ? "warn" : "ok"}`}>
      <span className="dot" aria-hidden="true" />
      {status === "masuk" ? "Masuk" : "Keluar"}
    </span>
  );
}

export function AktifBadge({ aktif }: { aktif: boolean }) {
  return (
    <span className={`badge ${aktif ? "ok" : "danger"}`}>
      <span className="dot" aria-hidden="true" />
      {aktif ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const label = role === "admin" ? "Admin" : role === "petugas" ? "Petugas" : "Owner";
  return <span className={`badge ${role === "admin" ? "info" : role === "petugas" ? "ok" : ""}`}>{label}</span>;
}
