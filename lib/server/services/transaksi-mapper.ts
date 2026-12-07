import type { StatusTransaksi, TransaksiRow } from "@/lib/types";

export type TrxDbRow = {
  id_parkir: number;
  id_kendaraan: number;
  plat_nomor: string;
  jenis_kendaraan: string;
  pemilik: string | null;
  warna?: string | null;
  nama_area: string;
  waktu_masuk: string | Date;
  waktu_keluar: string | Date | null;
  tarif_per_jam: string | number;
  durasi_jam: number | null;
  biaya_total: string | number | null;
  status: StatusTransaksi;
  petugas: string;
  id_user: number;
};

export function isoTimestamp(value: string | Date | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function mapTransaksi(row: TrxDbRow): TransaksiRow {
  return {
    id_parkir: Number(row.id_parkir),
    id_kendaraan: Number(row.id_kendaraan),
    plat_nomor: row.plat_nomor,
    jenis_kendaraan: row.jenis_kendaraan,
    pemilik: row.pemilik,
    nama_area: row.nama_area,
    waktu_masuk: isoTimestamp(row.waktu_masuk) ?? "",
    waktu_keluar: isoTimestamp(row.waktu_keluar),
    tarif_per_jam: Number(row.tarif_per_jam),
    durasi_jam: row.durasi_jam == null ? null : Number(row.durasi_jam),
    biaya_total: row.biaya_total == null ? null : Number(row.biaya_total),
    status: row.status,
    petugas: row.petugas,
    id_user: Number(row.id_user),
  };
}
