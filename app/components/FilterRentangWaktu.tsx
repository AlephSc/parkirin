"use client";

import type { FormEvent, ReactNode } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { daysAgoJakarta, monthStartJakarta, todayJakarta } from "@/lib/format";

export type Rentang = { dari: string; sampai: string };

function formatJakarta(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function presetHariIni(): Rentang {
  const hari = todayJakarta();
  return { dari: hari, sampai: hari };
}

export function preset7Hari(): Rentang {
  return { dari: daysAgoJakarta(6), sampai: todayJakarta() };
}

export function presetBulanIni(): Rentang {
  return { dari: monthStartJakarta(), sampai: todayJakarta() };
}

export function presetBulanLalu(): Rentang {
  const awalBulanIni = new Date(`${monthStartJakarta()}T00:00:00+07:00`);
  const akhirBulanLalu = formatJakarta(new Date(awalBulanIni.getTime() - 86_400_000));
  return { dari: `${akhirBulanLalu.slice(0, 7)}-01`, sampai: akhirBulanLalu };
}

const PRESETS: { label: string; ambil: () => Rentang }[] = [
  { label: "Hari ini", ambil: presetHariIni },
  { label: "7 hari", ambil: preset7Hari },
  { label: "Bulan ini", ambil: presetBulanIni },
  { label: "Bulan lalu", ambil: presetBulanLalu },
];

/** Filter rentang tanggal dengan preset cepat; dipakai halaman rekap dan log. */
export default function FilterRentangWaktu({
  dari,
  sampai,
  onDari,
  onSampai,
  onSubmit,
  busy = false,
  children,
}: {
  dari: string;
  sampai: string;
  onDari: (value: string) => void;
  onSampai: (value: string) => void;
  onSubmit: () => void;
  busy?: boolean;
  children?: ReactNode;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <>
      <div className="preset-row" aria-label="Preset rentang tanggal">
        {PRESETS.map((preset) => {
          const nilai = preset.ambil();
          const active = nilai.dari === dari && nilai.sampai === sampai;
          return (
            <button
              key={preset.label}
              type="button"
              className="preset"
              aria-pressed={active}
              onClick={() => {
                onDari(nilai.dari);
                onSampai(nilai.sampai);
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <form className="filter-bar" onSubmit={submit}>
        <div className="field">
          <label htmlFor="filter-dari">Dari tanggal</label>
          <input
            id="filter-dari"
            className="input"
            type="date"
            value={dari}
            max={sampai || undefined}
            onChange={(event) => onDari(event.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="filter-sampai">Sampai tanggal</label>
          <input
            id="filter-sampai"
            className="input"
            type="date"
            value={sampai}
            min={dari || undefined}
            onChange={(event) => onSampai(event.target.value)}
            required
          />
        </div>
        {children}
        <div className="filter-actions">
          <button className="btn btn-primary" type="submit" disabled={busy || !dari || !sampai}>
            {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
            {busy ? "Memuat…" : "Terapkan"}
          </button>
        </div>
      </form>
    </>
  );
}
