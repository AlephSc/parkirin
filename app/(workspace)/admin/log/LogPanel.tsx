"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import Alert from "@/app/components/Alert";
import DataTable from "@/app/components/DataTable";
import FilterRentangWaktu, { preset7Hari } from "@/app/components/FilterRentangWaktu";
import { formatDateTime } from "@/lib/format";
import type { LogRow, Pagination, UserRow } from "@/lib/types";

type LogData = { items: LogRow[]; pagination: Pagination };

export default function LogPanel({ initial, users }: { initial: LogData; users: UserRow[] }) {
  const awal = preset7Hari();
  const [dari, setDari] = useState(awal.dari);
  const [sampai, setSampai] = useState(awal.sampai);
  const [q, setQ] = useState("");
  const [idUser, setIdUser] = useState("");
  const [data, setData] = useState<LogData>(initial);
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
        limit: "15",
      });
      if (q.trim()) params.set("q", q.trim());
      if (idUser) params.set("id_user", idUser);
      const response = await fetch(`/api/log?${params.toString()}`, { cache: "no-store" });
      const body = (await response.json().catch(() => null)) as
        | (LogData & { error?: { message?: string } })
        | null;
      if (!response.ok) throw new Error(body?.error?.message || "Log gagal dimuat.");
      setData(body as LogData);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Log gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }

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
          <label htmlFor="log-q">Cari aktivitas</label>
          <input
            id="log-q"
            className="input"
            type="search"
            placeholder="Contoh: transaksi, user, tarif"
            value={q}
            maxLength={100}
            onChange={(event) => setQ(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="log-user">Pelaku</label>
          <select
            id="log-user"
            className="select"
            value={idUser}
            onChange={(event) => setIdUser(event.target.value)}
          >
            <option value="">Semua user</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.nama_lengkap} ({user.username})
              </option>
            ))}
          </select>
        </div>
      </FilterRentangWaktu>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Jejak aktivitas</h2>
            <p>
              {data.pagination.total} aktivitas pada rentang ini. Log tidak dapat diubah atau dihapus.
            </p>
          </div>
          <ScrollText size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />
        </div>
        <div className="panel-body flush">
          <DataTable
            minWidth={720}
            rows={data.items}
            getKey={(row) => row.id_log}
            emptyTitle="Tidak ada aktivitas"
            emptyDescription="Coba ubah rentang tanggal, kata kunci, atau filter pelaku."
            columns={[
              {
                key: "waktu",
                label: "Waktu",
                render: (row) => (
                  <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {formatDateTime(row.waktu_aktivitas)}
                  </span>
                ),
              },
              {
                key: "pelaku",
                label: "Pelaku",
                render: (row) => (
                  <>
                    <span>{row.nama_lengkap ?? "User dihapus"}</span>
                    <span className="sub">{row.username ? `@${row.username}` : "—"}</span>
                  </>
                ),
              },
              { key: "aksi", label: "Aktivitas", render: (row) => row.aktivitas },
            ]}
          />
        </div>
        <div className="pagination">
          <span>
            Halaman {data.pagination.page} dari {data.pagination.totalPages}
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
