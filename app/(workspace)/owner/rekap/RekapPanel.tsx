"use client";

import { useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Download,
  LoaderCircle,
  ReceiptText,
  Route,
  Users,
} from "lucide-react";
import Alert from "@/app/components/Alert";
import DataTable from "@/app/components/DataTable";
import FilterRentangWaktu from "@/app/components/FilterRentangWaktu";
import SummaryCards from "@/app/components/SummaryCards";
import { formatDateShort, formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import type { RekapData } from "@/lib/types";

type GroupMode = "auto" | "hari" | "bulan";

function labelPeriode(periode: string): string {
  if (periode.length === 7) {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      month: "short",
      year: "numeric",
    }).format(new Date(`${periode}-01T00:00:00+07:00`));
  }
  return formatDateShort(new Date(`${periode}T00:00:00+07:00`));
}

function csvCell(value: string | number | null): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function RekapPanel({ initial }: { initial: RekapData }) {
  const [dari, setDari] = useState(initial.dari);
  const [sampai, setSampai] = useState(initial.sampai);
  const [group, setGroup] = useState<GroupMode>("auto");
  const [data, setData] = useState<RekapData>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function muat(halaman = 1) {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({
        dari,
        sampai,
        page: String(halaman),
        limit: "10",
      });
      if (group !== "auto") params.set("group", group);
      const response = await fetch(`/api/rekap?${params.toString()}`, { cache: "no-store" });
      const body = (await response.json().catch(() => null)) as
        | (RekapData & { error?: { message?: string } })
        | null;
      if (!response.ok) throw new Error(body?.error?.message || "Rekap gagal dimuat.");
      setData(body as RekapData);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rekap gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }

  function unduhCsv() {
    const baris = [
      ["ID", "Plat", "Jenis", "Area", "Masuk", "Keluar", "Durasi (jam)", "Tarif/jam", "Biaya", "Petugas"],
      ...data.transaksi.map((row) => [
        row.id_parkir,
        row.plat_nomor,
        row.jenis_kendaraan,
        row.nama_area,
        formatDateTime(row.waktu_masuk),
        formatDateTime(row.waktu_keluar),
        row.durasi_jam ?? "",
        row.tarif_per_jam,
        row.biaya_total ?? "",
        row.petugas,
      ]),
    ];
    const isi = "\uFEFF" + baris.map((row) => row.map(csvCell).join(";")).join("\r\n");
    const blob = new Blob([isi], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rekap-parkirin-${data.dari}-${data.sampai}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const maks = Math.max(1, ...data.kelompok.map((row) => row.pendapatan));

  return (
    <>
      <FilterRentangWaktu
        dari={dari}
        sampai={sampai}
        onDari={setDari}
        onSampai={setSampai}
        onSubmit={() => muat(1)}
        busy={busy}
      >
        <div className="field">
          <label htmlFor="rekap-group">Pengelompokan</label>
          <select
            id="rekap-group"
            className="select"
            value={group}
            onChange={(event) => setGroup(event.target.value as GroupMode)}
          >
            <option value="auto">Otomatis</option>
            <option value="hari">Per hari</option>
            <option value="bulan">Per bulan</option>
          </select>
        </div>
      </FilterRentangWaktu>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="rekap-caption">
        <ReceiptText size={15} aria-hidden="true" />
        Rekap {formatDateShort(`${data.dari}T00:00:00+07:00`)} – {formatDateShort(`${data.sampai}T00:00:00+07:00`)} ·
        dikelompokkan per {data.group === "hari" ? "hari" : "bulan"}
        {busy ? <LoaderCircle size={14} className="spin" aria-hidden="true" /> : null}
      </div>

      <SummaryCards
        items={[
          {
            label: "Total pendapatan",
            value: formatRupiah(data.ringkasan.total_pendapatan),
            note: "Transaksi selesai pada rentang ini",
            icon: <CircleDollarSign size={16} aria-hidden="true" />,
          },
          {
            label: "Jumlah transaksi",
            value: formatNumber(data.ringkasan.jumlah_transaksi),
            note: `Rata-rata ${formatRupiah(data.ringkasan.rata_rata)}`,
            icon: <ReceiptText size={16} aria-hidden="true" />,
          },
          {
            label: "Kendaraan unik",
            value: formatNumber(data.ringkasan.kendaraan_unik),
            note: "Plat berbeda yang keluar",
            icon: <Users size={16} aria-hidden="true" />,
          },
          {
            label: "Periode",
            value: data.group === "hari" ? "Harian" : "Bulanan",
            note: `${data.kelompok.length} kelompok data`,
            icon: <Route size={16} aria-hidden="true" />,
          },
        ]}
      />

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div>
            <h2>Tren pendapatan</h2>
            <p>Total biaya parkir per {data.group === "hari" ? "hari" : "bulan"} pada rentang terpilih.</p>
          </div>
          <BarChart3 size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />
        </div>
        <div className="panel-body">
          {data.kelompok.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
              Belum ada transaksi selesai pada rentang ini.
            </p>
          ) : (
            <div className="chart" role="img" aria-label="Grafik pendapatan per periode">
              {data.kelompok.map((row) => (
                <div className="chart-row" key={row.periode}>
                  <span className="chart-label">{labelPeriode(row.periode)}</span>
                  <div className="chart-track">
                    <span
                      className="chart-bar"
                      style={{ width: `${Math.max(2, Math.round((row.pendapatan / maks) * 100))}%` }}
                    />
                  </div>
                  <span className="chart-value">
                    {formatRupiah(row.pendapatan)}
                    <span className="sub">{row.jumlah} transaksi</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Rincian transaksi</h2>
            <p>
              {data.pagination.total} transaksi selesai. Halaman {data.pagination.page} dari {data.pagination.totalPages}.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={unduhCsv}
            disabled={data.transaksi.length === 0}
          >
            <Download size={15} aria-hidden="true" />
            Unduh CSV (halaman ini)
          </button>
        </div>
        <div className="panel-body flush">
          <DataTable
            minWidth={860}
            rows={data.transaksi}
            getKey={(row) => row.id_parkir}
            emptyTitle="Tidak ada transaksi selesai"
            emptyDescription="Ubah rentang tanggal atau pastikan kendaraan sudah diproses keluar."
            columns={[
              {
                key: "keluar",
                label: "Waktu keluar",
                render: (row) => (
                  <span style={{ whiteSpace: "nowrap" }}>{formatDateTime(row.waktu_keluar)}</span>
                ),
              },
              {
                key: "kendaraan",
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
                key: "durasi",
                label: "Durasi",
                align: "right",
                render: (row) => (row.durasi_jam == null ? "—" : `${row.durasi_jam} jam`),
              },
              {
                key: "tarif",
                label: "Tarif/jam",
                align: "right",
                render: (row) => formatRupiah(row.tarif_per_jam),
              },
              {
                key: "biaya",
                label: "Biaya",
                align: "right",
                render: (row) => <strong>{formatRupiah(row.biaya_total)}</strong>,
              },
              { key: "petugas", label: "Petugas", render: (row) => row.petugas },
            ]}
          />
        </div>
        <div className="pagination">
          <span>
            Total {formatRupiah(data.ringkasan.total_pendapatan)} dari {data.ringkasan.jumlah_transaksi} transaksi
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => muat(data.pagination.page - 1)}
              disabled={busy || data.pagination.page <= 1}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              Sebelumnya
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => muat(data.pagination.page + 1)}
              disabled={busy || data.pagination.page >= data.pagination.totalPages}
            >
              Berikutnya
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
