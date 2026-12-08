import Link from "next/link";
import { Car, CircleDollarSign, ClipboardList, SquareParking, Users, WalletCards } from "lucide-react";
import { requireRole } from "@/lib/server/auth";
import { getRingkasanAdmin } from "@/lib/server/services/dashboard";
import { listAreaPublik } from "@/lib/server/services/area";
import { listTransaksiTerbaru } from "@/lib/server/services/transaksi";
import { listLog } from "@/lib/server/services/log";
import PageHeader from "@/app/components/PageHeader";
import SummaryCards from "@/app/components/SummaryCards";
import DataTable from "@/app/components/DataTable";
import { BadgeStatus } from "@/app/components/Badges";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";

export const metadata = { title: "Dashboard Admin" };

export default async function AdminDashboardPage() {
  const actor = await requireRole("admin");
  const [ringkasan, area, terbaru, log] = await Promise.all([
    getRingkasanAdmin(),
    listAreaPublik(),
    listTransaksiTerbaru(6),
    listLog(actor, { page: 1, limit: 6 }),
  ]);

  const okupansi = ringkasan.area_kapasitas
    ? Math.round((ringkasan.area_terisi / ringkasan.area_kapasitas) * 100)
    : 0;

  return (
    <>
      <PageHeader
        title={`Selamat datang, ${actor.nama_lengkap.split(" ")[0]}`}
        description="Ringkasan operasi parkir hari ini. Kelola data induk lewat menu di samping; semua perubahan tercatat di log."
      >
        <Link className="btn btn-secondary" href="/admin/log">
          <ClipboardList size={16} aria-hidden="true" />
          Lihat log
        </Link>
        <Link className="btn btn-primary" href="/admin/kendaraan">
          <Car size={16} aria-hidden="true" />
          Data kendaraan
        </Link>
      </PageHeader>

      <SummaryCards
        items={[
          {
            label: "Kendaraan terdaftar",
            value: formatNumber(ringkasan.kendaraan),
            note: "Data induk kendaraan",
            icon: <Car size={16} aria-hidden="true" />,
          },
          {
            label: "Transaksi hari ini",
            value: formatNumber(ringkasan.transaksi_hari_ini),
            note: "Berdasarkan waktu masuk",
            icon: <WalletCards size={16} aria-hidden="true" />,
          },
          {
            label: "Area terisi",
            value: `${formatNumber(ringkasan.area_terisi)} / ${formatNumber(ringkasan.area_kapasitas)}`,
            note: `Okupansi ${okupansi}%`,
            icon: <SquareParking size={16} aria-hidden="true" />,
          },
          {
            label: "Pendapatan hari ini",
            value: formatRupiah(ringkasan.pendapatan_hari_ini),
            note: `${formatNumber(ringkasan.user_aktif)} user aktif`,
            icon: <CircleDollarSign size={16} aria-hidden="true" />,
          },
        ]}
      />

      <div className="split-grid" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Transaksi terbaru</h2>
              <p>Enam catatan terakhir, baik yang masih parkir maupun sudah keluar.</p>
            </div>
            <Link className="link-action" href="/admin/log">
              Lihat log aktivitas
            </Link>
          </div>
          <div className="panel-body flush">
            <DataTable
              minWidth={620}
              rows={terbaru}
              getKey={(row) => row.id_parkir}
              emptyTitle="Belum ada transaksi"
              emptyDescription="Transaksi yang dicatat petugas akan tampil di sini."
              columns={[
                {
                  key: "plat",
                  label: "Kendaraan",
                  render: (row) => (
                    <>
                      <span className="mono">{row.plat_nomor}</span>
                      <span className="sub" style={{ textTransform: "capitalize" }}>
                        {row.jenis_kendaraan} · {row.nama_area}
                      </span>
                    </>
                  ),
                },
                {
                  key: "masuk",
                  label: "Masuk",
                  render: (row) => formatDateTime(row.waktu_masuk),
                },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => <BadgeStatus status={row.status} />,
                },
                {
                  key: "biaya",
                  label: "Biaya",
                  align: "right",
                  render: (row) => (row.biaya_total == null ? "—" : formatRupiah(row.biaya_total)),
                },
              ]}
            />
          </div>
        </section>

        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Kapasitas area</h2>
                <p>Pantau ketersediaan tempat parkir.</p>
              </div>
              <Link className="link-action" href="/admin/area">
                Kelola
              </Link>
            </div>
            <div className="panel-body">
              <div className="stack" style={{ gap: 14 }}>
                {area.map((item) => {
                  const persen = item.kapasitas ? Math.min(100, Math.round((item.terisi / item.kapasitas) * 100)) : 0;
                  return (
                    <div key={item.id_area}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                        <strong>{item.nama_area}</strong>
                        <span style={{ color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
                          {item.terisi}/{item.kapasitas}
                        </span>
                      </div>
                      <div className="meter" style={{ marginTop: 6 }} aria-hidden="true">
                        <span
                          style={{
                            width: `${persen}%`,
                            background: persen >= 100 ? "var(--danger)" : persen > 70 ? "var(--warn)" : "var(--accent)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Aktivitas terakhir</h2>
                <p>Jejak audit aksi penting.</p>
              </div>
              <Users size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />
            </div>
            <div className="panel-body">
              <ul className="feed">
                {log.items.length === 0 ? (
                  <li className="feed-empty">Belum ada aktivitas tercatat.</li>
                ) : (
                  log.items.map((item) => (
                    <li key={item.id_log}>
                      <span className="feed-dot" aria-hidden="true" />
                      <div>
                        <strong>{item.aktivitas}</strong>
                        <span>
                          {item.nama_lengkap ?? "User dihapus"} · {formatDateTime(item.waktu_aktivitas)}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
