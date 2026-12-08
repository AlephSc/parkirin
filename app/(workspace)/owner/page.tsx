import Link from "next/link";
import { ChartNoAxesColumn, CircleDollarSign, ReceiptText, Users, WalletCards } from "lucide-react";
import { requireRole } from "@/lib/server/auth";
import { getRingkasanOwner } from "@/lib/server/services/dashboard";
import { getRekap } from "@/lib/server/services/rekap";
import PageHeader from "@/app/components/PageHeader";
import SummaryCards from "@/app/components/SummaryCards";
import DataTable from "@/app/components/DataTable";
import { formatDateShort, formatNumber, formatRupiah } from "@/lib/format";

export const metadata = { title: "Dashboard Owner" };

export default async function OwnerDashboardPage() {
  const actor = await requireRole("owner");
  const [ringkasan, rekap] = await Promise.all([
    getRingkasanOwner(),
    getRekap(actor, { page: 1, limit: 6 }),
  ]);

  const maks = Math.max(1, ...rekap.kelompok.map((row) => row.pendapatan));

  return (
    <>
      <PageHeader
        title={`Ringkasan ${formatDateShort(new Date())}`}
        description="Pantau performa parkir bulan berjalan. Buka rekap untuk memilih rentang tanggal dan mengunduh data."
      >
        <Link className="btn btn-secondary" href="/owner/rekap">
          <ChartNoAxesColumn size={16} aria-hidden="true" />
          Rekap lengkap
        </Link>
      </PageHeader>

      <SummaryCards
        items={[
          {
            label: "Pendapatan bulan ini",
            value: formatRupiah(ringkasan.pendapatan_bulan_ini),
            note: `${formatNumber(ringkasan.transaksi_bulan_ini)} transaksi selesai`,
            icon: <CircleDollarSign size={16} aria-hidden="true" />,
          },
          {
            label: "Rata-rata per transaksi",
            value: formatRupiah(ringkasan.rata_rata),
            note: "Bulan berjalan",
            icon: <ReceiptText size={16} aria-hidden="true" />,
          },
          {
            label: "Kendaraan aktif",
            value: formatNumber(ringkasan.kendaraan_aktif),
            note: `Dari ${formatNumber(ringkasan.total_kendaraan)} kendaraan terdaftar`,
            icon: <WalletCards size={16} aria-hidden="true" />,
          },
          {
            label: "Hari ini",
            value: formatDateShort(new Date()),
            note: "Zona waktu Asia/Jakarta",
            icon: <Users size={16} aria-hidden="true" />,
          },
        ]}
      />

      <div className="split-grid" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Pendapatan harian bulan ini</h2>
              <p>Hanya transaksi yang sudah selesai (kendaraan keluar).</p>
            </div>
            <Link className="link-action" href="/owner/rekap">
              Detail
            </Link>
          </div>
          <div className="panel-body">
            {rekap.kelompok.length === 0 ? (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                Belum ada transaksi selesai bulan ini.
              </p>
            ) : (
              <div className="chart" role="img" aria-label="Grafik pendapatan harian bulan ini">
                {rekap.kelompok.slice(-12).map((row) => (
                  <div className="chart-row" key={row.periode}>
                    <span className="chart-label">{formatDateShort(`${row.periode}T00:00:00+07:00`)}</span>
                    <div className="chart-track">
                      <span
                        className="chart-bar"
                        style={{ width: `${Math.max(2, Math.round((row.pendapatan / maks) * 100))}%` }}
                      />
                    </div>
                    <span className="chart-value">{formatRupiah(row.pendapatan)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Transaksi terakhir</h2>
              <p>Enam transaksi selesai terbaru bulan ini.</p>
            </div>
          </div>
          <div className="panel-body flush">
            <DataTable
              minWidth={520}
              rows={rekap.transaksi}
              getKey={(row) => row.id_parkir}
              emptyTitle="Belum ada transaksi selesai"
              emptyDescription="Data akan tampil setelah petugas memproses kendaraan keluar."
              columns={[
                {
                  key: "kendaraan",
                  label: "Kendaraan",
                  render: (row) => (
                    <>
                      <span className="mono">{row.plat_nomor}</span>
                      <span className="sub">{row.nama_area}</span>
                    </>
                  ),
                },
                {
                  key: "durasi",
                  label: "Durasi",
                  align: "right",
                  render: (row) => (row.durasi_jam == null ? "—" : `${row.durasi_jam} jam`),
                },
                {
                  key: "biaya",
                  label: "Biaya",
                  align: "right",
                  render: (row) => <strong>{formatRupiah(row.biaya_total)}</strong>,
                },
              ]}
            />
          </div>
        </section>
      </div>
    </>
  );
}
