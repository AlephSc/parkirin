import { redirect } from "next/navigation";
import { ShieldCheck, SquareParking } from "lucide-react";
import { dashboardFor, getSessionUser } from "@/lib/server/auth";
import LoginForm from "./LoginForm";

export const metadata = {
  title: "Masuk",
  description: "Masuk ke aplikasi parkir Parkirin sebagai admin, petugas, atau owner.",
};

const DEMO_ACCOUNTS = [
  { role: "Admin", username: "admin", password: "Admin#2026" },
  { role: "Petugas", username: "petugas", password: "Petugas#2026" },
  { role: "Owner", username: "owner", password: "Owner#2026" },
];

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(dashboardFor(user.role));
  const showDemo = process.env.PARKIRIN_SHOW_DEMO === "1" || process.env.NODE_ENV !== "production";

  return (
    <main className="login-shell">
      <section className="login-aside" aria-label="Tentang Parkirin">
        <a className="login-brand" href="/login">
          <span className="brand-mark" aria-hidden="true">
            <SquareParking size={24} />
          </span>
          <span>
            <strong>Parkirin</strong>
            <span>Parkir tertib, angka akurat.</span>
          </span>
        </a>

        <div>
          <h1>Satu tempat untuk mencatat setiap kendaraan.</h1>
          <p className="lead">
            Dari kendaraan masuk, hitung biaya keluar, sampai rekap pendapatan owner —
            semuanya tercatat rapi dan bisa diaudit.
          </p>
          <ol className="login-roles">
            <li>
              <span className="num" aria-hidden="true">01</span>
              <span>
                <b>Admin</b> Mengelola user, tarif, area, kendaraan, dan membaca log aktivitas.
              </span>
            </li>
            <li>
              <span className="num" aria-hidden="true">02</span>
              <span>
                <b>Petugas</b> Mencatat kendaraan masuk dan keluar, lalu mencetak struk parkir.
              </span>
            </li>
            <li>
              <span className="num" aria-hidden="true">03</span>
              <span>
                <b>Owner</b> Membaca rekap transaksi dan pendapatan pada rentang waktu yang dipilih.
              </span>
            </li>
          </ol>
        </div>

        <p className="login-foot">
          <ShieldCheck size={13} aria-hidden="true" /> Sesi dilindungi cookie HttpOnly. Setiap aksi penting masuk log.
        </p>
      </section>

      <section className="login-main">
        <LoginForm demoAccounts={showDemo ? DEMO_ACCOUNTS : []} />
      </section>
    </main>
  );
}
