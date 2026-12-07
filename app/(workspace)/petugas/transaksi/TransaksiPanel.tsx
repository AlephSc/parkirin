"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRightLeft,
  CarFront,
  LoaderCircle,
  Printer,
  ReceiptText,
  Search,
  SquareParking,
} from "lucide-react";
import Alert from "@/app/components/Alert";
import DataTable from "@/app/components/DataTable";
import ModalKonfirmasiHapus from "@/app/components/ModalKonfirmasiHapus";
import { BadgeStatus } from "@/app/components/Badges";
import { formatDateTime, formatRupiah } from "@/lib/format";
import type { AreaRow, KendaraanRow, Pagination, StatusTransaksi, TransaksiRow } from "@/lib/types";

type KendaraanPetugas = KendaraanRow & { sedang_parkir: boolean };
type DataTransaksi = { items: TransaksiRow[]; pagination: Pagination; aktif: number };

type Mode = "terdaftar" | "baru";

export default function TransaksiPanel({
  areas,
  kendaraan,
  data,
}: {
  areas: AreaRow[];
  kendaraan: KendaraanPetugas[];
  data: DataTransaksi;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("terdaftar");
  const [idArea, setIdArea] = useState("");
  const [idKendaraan, setIdKendaraan] = useState("");
  const [plat, setPlat] = useState("");
  const [jenis, setJenis] = useState("mobil");
  const [warna, setWarna] = useState("");
  const [pemilik, setPemilik] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState("");
  const [akanKeluar, setAkanKeluar] = useState<TransaksiRow | null>(null);
  const [keluarBusy, setKeluarBusy] = useState(false);
  const [tab, setTab] = useState<"semua" | StatusTransaksi>("semua");
  const [q, setQ] = useState("");

  const aktif = data.items.filter((row) => row.status === "masuk");
  const tersedia = kendaraan.filter((row) => !row.sedang_parkir);
  const areaPenuh = areas.filter((row) => row.terisi >= row.kapasitas).length;

  const riwayat = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return data.items.filter((row) => {
      if (tab !== "semua" && row.status !== tab) return false;
      if (!kata) return true;
      return `${row.plat_nomor} ${row.nama_area} ${row.pemilik ?? ""} ${row.petugas}`
        .toLowerCase()
        .includes(kata);
    });
  }, [data.items, q, tab]);

  async function simpanMasuk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFormError("");
    setToast("");

    if (!idArea) {
      setFormError("Pilih area parkir terlebih dahulu.");
      return;
    }
    if (mode === "terdaftar" && !idKendaraan) {
      setFormError("Pilih kendaraan terdaftar, atau ubah ke mode kendaraan baru.");
      return;
    }
    if (mode === "baru" && plat.trim().length < 3) {
      setFormError("Plat nomor minimal 3 karakter.");
      return;
    }

    const payload: Record<string, unknown> = { id_area: Number(idArea) };
    if (mode === "terdaftar") {
      payload.id_kendaraan = Number(idKendaraan);
    } else {
      payload.plat_nomor = plat;
      payload.jenis_kendaraan = jenis;
      payload.warna = warna || null;
      payload.pemilik = pemilik || null;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/transaksi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => null)) as
        | { id_parkir?: number; plat_nomor?: string; nama_area?: string; error?: { message?: string } }
        | null;
      if (!response.ok) throw new Error(body?.error?.message || "Transaksi masuk gagal disimpan.");
      setToast(
        `Kendaraan ${body?.plat_nomor ?? plat} tercatat masuk di ${body?.nama_area ?? "area"} (transaksi #${body?.id_parkir ?? "—"}).`,
      );
      setIdKendaraan("");
      setPlat("");
      setWarna("");
      setPemilik("");
      router.refresh();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Transaksi masuk gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function konfirmasiKeluar() {
    if (!akanKeluar || keluarBusy) return;
    setKeluarBusy(true);
    setFormError("");
    try {
      const response = await fetch(`/api/transaksi/${akanKeluar.id_parkir}/keluar`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(body?.error?.message || "Transaksi keluar gagal.");
      const id = akanKeluar.id_parkir;
      setAkanKeluar(null);
      router.push(`/petugas/struk/${id}`);
      router.refresh();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Transaksi keluar gagal.");
      setAkanKeluar(null);
    } finally {
      setKeluarBusy(false);
    }
  }

  return (
    <>
      {toast ? <Alert tone="success">{toast}</Alert> : null}
      {formError ? <Alert tone="error">{formError}</Alert> : null}

      <div className="split-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Catat kendaraan masuk</h2>
              <p>Pilih kendaraan terdaftar atau daftarkan plat baru dalam satu langkah.</p>
            </div>
            <CarFront size={17} aria-hidden="true" style={{ color: "var(--muted)" }} />
          </div>
          <div className="panel-body">
            <div className="preset-row" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="preset"
                aria-pressed={mode === "terdaftar"}
                onClick={() => {
                  setMode("terdaftar");
                  setFormError("");
                }}
              >
                Kendaraan terdaftar
              </button>
              <button
                type="button"
                className="preset"
                aria-pressed={mode === "baru"}
                onClick={() => {
                  setMode("baru");
                  setFormError("");
                }}
              >
                Kendaraan baru
              </button>
            </div>

            <form onSubmit={simpanMasuk}>
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="trx-area">Area parkir</label>
                  <select
                    id="trx-area"
                    className="select"
                    value={idArea}
                    onChange={(event) => setIdArea(event.target.value)}
                    required
                  >
                    <option value="">— Pilih area —</option>
                    {areas.map((area) => {
                      const penuh = area.terisi >= area.kapasitas;
                      return (
                        <option key={area.id_area} value={area.id_area} disabled={penuh}>
                          {area.nama_area} · {area.terisi}/{area.kapasitas} {penuh ? "(penuh)" : `· sisa ${area.kapasitas - area.terisi}`}
                        </option>
                      );
                    })}
                  </select>
                  {areaPenuh > 0 ? (
                    <span className="hint">{areaPenuh} area penuh dan tidak dapat dipilih.</span>
                  ) : null}
                </div>

                {mode === "terdaftar" ? (
                  <div className="field full">
                    <label htmlFor="trx-kendaraan">Kendaraan</label>
                    <select
                      id="trx-kendaraan"
                      className="select"
                      value={idKendaraan}
                      onChange={(event) => setIdKendaraan(event.target.value)}
                      required
                    >
                      <option value="">— Pilih kendaraan —</option>
                      {kendaraan.map((item) => (
                        <option key={item.id_kendaraan} value={item.id_kendaraan} disabled={item.sedang_parkir}>
                          {item.plat_nomor} · {item.jenis_kendaraan}
                          {item.sedang_parkir ? " (masih parkir)" : ""}
                        </option>
                      ))}
                    </select>
                    <span className="hint">
                      {tersedia.length} kendaraan siap dipilih. Kendaraan yang masih parkir dinonaktifkan.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="trx-plat">Plat nomor</label>
                      <input
                        id="trx-plat"
                        className="input"
                        value={plat}
                        onChange={(event) => setPlat(event.target.value.toUpperCase())}
                        placeholder="B 1234 XYZ"
                        maxLength={15}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trx-jenis">Jenis kendaraan</label>
                      <select
                        id="trx-jenis"
                        className="select"
                        value={jenis}
                        onChange={(event) => setJenis(event.target.value)}
                      >
                        <option value="motor">Motor</option>
                        <option value="mobil">Mobil</option>
                        <option value="lainnya">Lainnya</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="trx-warna">Warna (opsional)</label>
                      <input
                        id="trx-warna"
                        className="input"
                        value={warna}
                        onChange={(event) => setWarna(event.target.value)}
                        maxLength={20}
                        placeholder="Hitam"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="trx-pemilik">Pemilik (opsional)</label>
                      <input
                        id="trx-pemilik"
                        className="input"
                        value={pemilik}
                        onChange={(event) => setPemilik(event.target.value)}
                        maxLength={100}
                        placeholder="Nama pemilik"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="form-actions">
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <SquareParking size={16} aria-hidden="true" />}
                  {busy ? "Menyimpan…" : "Catat masuk"}
                </button>
              </div>
            </form>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Sedang parkir</h2>
              <p>{data.aktif} kendaraan aktif. Proses keluar untuk menghitung biaya.</p>
            </div>
            <span className="badge warn">
              <span className="dot" aria-hidden="true" />
              {aktif.length} tampil
            </span>
          </div>
          <div className="panel-body flush">
            <DataTable
              minWidth={560}
              rows={aktif}
              getKey={(row) => row.id_parkir}
              emptyTitle="Tidak ada kendaraan aktif"
              emptyDescription="Kendaraan yang baru dicatat masuk akan muncul di sini."
              columns={[
                {
                  key: "plat",
                  label: "Kendaraan",
                  render: (row) => (
                    <>
                      <span className="mono">{row.plat_nomor}</span>
                      <span className="sub">{row.nama_area}</span>
                    </>
                  ),
                },
                {
                  key: "masuk",
                  label: "Masuk",
                  render: (row) => <span style={{ whiteSpace: "nowrap" }}>{formatDateTime(row.waktu_masuk)}</span>,
                },
                {
                  key: "tarif",
                  label: "Tarif/jam",
                  align: "right",
                  render: (row) => formatRupiah(row.tarif_per_jam),
                },
                {
                  key: "aksi",
                  label: "Aksi",
                  align: "right",
                  render: (row) => (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setAkanKeluar(row)}
                    >
                      <ArrowRightLeft size={14} aria-hidden="true" />
                      Keluar
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Riwayat transaksi</h2>
            <p>Seratus transaksi terbaru. Transaksi selesai dapat dicetak ulang.</p>
          </div>
          <div className="search-field">
            <Search size={15} aria-hidden="true" />
            <label className="sr-only" htmlFor="trx-cari">
              Cari transaksi
            </label>
            <input
              id="trx-cari"
              className="input"
              type="search"
              placeholder="Cari plat atau area…"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
        </div>
        <div className="panel-body">
          <div className="preset-row" style={{ marginBottom: 4 }}>
            {(["semua", "masuk", "keluar"] as const).map((nilai) => (
              <button
                key={nilai}
                type="button"
                className="preset"
                aria-pressed={tab === nilai}
                onClick={() => setTab(nilai)}
              >
                {nilai === "semua" ? "Semua" : nilai === "masuk" ? "Masuk" : "Keluar"}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body flush">
          <DataTable
            minWidth={820}
            rows={riwayat}
            getKey={(row) => row.id_parkir}
            emptyTitle="Tidak ada transaksi"
            emptyDescription="Ubah filter status atau kata kunci pencarian."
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
              { key: "masuk", label: "Masuk", render: (row) => formatDateTime(row.waktu_masuk) },
              {
                key: "keluar",
                label: "Keluar",
                render: (row) => (row.waktu_keluar ? formatDateTime(row.waktu_keluar) : "—"),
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
                render: (row) => (row.biaya_total == null ? "—" : <strong>{formatRupiah(row.biaya_total)}</strong>),
              },
              { key: "status", label: "Status", render: (row) => <BadgeStatus status={row.status} /> },
              {
                key: "struk",
                label: "Struk",
                align: "right",
                render: (row) =>
                  row.status === "keluar" ? (
                    <Link className="link-action" href={`/petugas/struk/${row.id_parkir}`}>
                      <Printer size={13} aria-hidden="true" />
                      Cetak
                    </Link>
                  ) : (
                    <span className="badge">Belum keluar</span>
                  ),
              },
            ]}
          />
        </div>
        <div className="pagination">
          <span>
            Menampilkan {riwayat.length} dari {data.pagination.total} transaksi
          </span>
          <Link className="link-action" href="/petugas">
            <ReceiptText size={14} aria-hidden="true" />
            Kembali ke dashboard
          </Link>
        </div>
      </section>

      <ModalKonfirmasiHapus
        open={!!akanKeluar}
        title="Proses kendaraan keluar?"
        description="Biaya dihitung otomatis: selisih jam dibulatkan ke atas, minimal satu jam. Struk akan terbuka setelah transaksi selesai."
        target={akanKeluar ? `${akanKeluar.plat_nomor} (${akanKeluar.nama_area})` : undefined}
        tone="primary"
        confirmLabel="Ya, proses keluar"
        busyLabel="Memproses…"
        busy={keluarBusy}
        onCancel={() => setAkanKeluar(null)}
        onConfirm={konfirmasiKeluar}
      />
    </>
  );
}
