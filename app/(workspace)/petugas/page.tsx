import Link from "next/link";
import { ArrowRightLeft, CircleDollarSign, Clock3, SquareParking, WalletCards } from "lucide-react";
import { requireRole } from "@/lib/server/auth";
import { getRingkasanPetugas } from "@/lib/server/services/dashboard";
import { listAreaPublik } from "@/lib/server/services/area";
import { listTransaksiPetugas } from "@/lib/server/services/transaksi";
import PageHeader from "@/app/components/PageHeader";
import SummaryCards from "@/app/components/SummaryCards";
import DataTable from "@/app/components/DataTable";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";

export const metadata = { title: "Dashboard Petugas" };

export default async function PetugasDashboardPage() {
  const actor = await requireRole("petugas");
  const [ringkasan, area, aktif] = await Promise.all([
    getRingkasanPetugas(),
    listAreaPublik(),
    listTransaksiPetugas(actor, { status: "masuk", page: 1, limit: 12 }),
  ]);

  return (
    <>
      <PageHeader
        title={`Halo, ${actor.nama_lengkap.split(" ")[0]}`}
        description="Catat kendaraan masuk dan keluar. Biaya dihitung otomatis dan struk siap dicetak setelah kendaraan keluar."
      >
        <Link className="btn btn-primary" href="/petugas/transaksi">
          <ArrowRightLeft size={16} aria-hidden="true" />
          Catat transaksi
        </Link>
      </PageHeader>

      <SummaryCards
        items={[
          {
            label: "Sedang parkir",
            value: formatNumber(ringkasan.sedang_parkir),
            note: "Kendaraan aktif di area",
            icon: <SquareParking size={16} aria-hidden="true" />,
          },
          {
            label: "Area terisi",
            value: `${formatNumber(ringkasan.area_terisi)} / ${formatNumber(ringkasan.area_kapasitas)}`,
            note: "Total seluruh area",
            icon: <Clock3 size={16} aria-hidden="true" />,
          },
          {
            label: "Selesai hari ini",
            value: formatNumber(ringkasan.selesai_hari_ini),
            note: "Transaksi keluar hari ini",
            icon: <WalletCards size={16} aria-hidden="true" />,
          },
          {
            label: "Pendapatan hari ini",
            value: formatRupiah(ringkasan.pendapatan_hari_ini),
            note: "Dari transaksi selesai",
            icon: <CircleDollarSign size={16} aria-hidden="true" />,
          },
        ]}
      />

      <div className="split-grid" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Kendaraan sedang parkir</h2>
              <p>Proses keluar dari halaman transaksi untuk mencetak struk.</p>
            </div>
            <Link className="link-action" href="/petugas/transaksi">
              Buka transaksi
            </Link>
          </div>
          <div className="panel-body flush">
            <DataTable
              minWidth={560}
              rows={aktif.items}
              getKey={(row) => row.id_parkir}
              emptyTitle="Area sedang kosong"
              emptyDescription="Catat kendaraan masuk lewat tombol transaksi di atas."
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
                  label: "Waktu masuk",
                  render: (row) => <span style={{ whiteSpace: "nowrap" }}>{formatDateTime(row.waktu_masuk)}</span>,
                },
                {
                  key: "tarif",
                  label: "Tarif/jam",
                  align: "right",
                  render: (row) => formatRupiah(row.tarif_per_jam),
                },
              ]}
            />
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Kapasitas area</h2>
              <p>Area penuh tidak dapat menerima kendaraan baru.</p>
            </div>
            <SquareParking size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />
          </div>
          <div className="panel-body">
            <div className="stack" style={{ gap: 14 }}>
              {area.map((item) => {
                const persen = item.kapasitas ? Math.min(100, Math.round((item.terisi / item.kapasitas) * 100)) : 0;
                const penuh = item.terisi >= item.kapasitas;
                return (
                  <div key={item.id_area}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                      <strong>{item.nama_area}</strong>
                      <span style={{ color: penuh ? "var(--danger)" : "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
                        {item.terisi}/{item.kapasitas} {penuh ? "· penuh" : ""}
                      </span>
                    </div>
                    <div className="meter" style={{ marginTop: 6 }} aria-hidden="true">
                      <span
                        style={{
                          width: `${persen}%`,
                          background: penuh ? "var(--danger)" : persen > 70 ? "var(--warn)" : "var(--accent)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
