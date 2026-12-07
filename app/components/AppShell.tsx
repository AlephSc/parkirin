import Link from "next/link";
import { SquareParking } from "lucide-react";
import SidebarNav from "./SidebarNav";
import LogoutButton from "./LogoutButton";
import { formatDate } from "@/lib/format";
import type { Role, SessionUser } from "@/lib/types";

const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  petugas: "Petugas",
  owner: "Owner",
};

export default function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const initial = user.nama_lengkap.trim().charAt(0).toUpperCase() || "P";
  return (
    <div className="app-shell">
      <aside className="rail">
        <Link className="brand" href={`/${user.role}`} aria-label="Parkirin, kembali ke dashboard">
          <span className="brand-mark">
            <SquareParking size={21} aria-hidden="true" />
          </span>
          <span className="brand-text">
            <strong>Parkirin</strong>
            <small>Parkir tertib, angka akurat.</small>
          </span>
        </Link>

        <div className="rail-label">Ruang kerja</div>
        <SidebarNav role={user.role} />

        <div className="rail-footer">
          <div className="user-chip">
            <span className="avatar" aria-hidden="true">
              {initial}
            </span>
            <div className="user-meta">
              <strong title={user.nama_lengkap}>{user.nama_lengkap}</strong>
              <span>{ROLE_LABEL[user.role]}</span>
            </div>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-context">
            <span className="live-dot" aria-hidden="true" />
            <span>Sistem parkir aktif</span>
          </div>
          <div className="topbar-right">
            <span className={`role-chip ${user.role}`}>{ROLE_LABEL[user.role]}</span>
            <span className="date-chip">{formatDate(new Date())}</span>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
