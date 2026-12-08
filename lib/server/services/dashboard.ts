import { query } from "../db";
import { todayJakarta } from "@/lib/format";

function rangeHariIni(): [Date, Date] {
  const start = new Date(`${todayJakarta()}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86_400_000);
  return [start, end];
}

export function rangeBulanUntuk(ym: string): [Date, Date] {
  const [year, month] = ym.split("-").map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const start = new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00+07:00`);
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+07:00`);
  return [start, end];
}

function rangeBulanIni(): [Date, Date] {
  return rangeBulanUntuk(todayJakarta().slice(0, 7));
}

export type RingkasanAdmin = {
  kendaraan: number;
  transaksi_hari_ini: number;
  area_terisi: number;
  area_kapasitas: number;
  pendapatan_hari_ini: number;
  user_aktif: number;
};

export async function getRingkasanAdmin(): Promise<RingkasanAdmin> {
  const [start, end] = rangeHariIni();
  const result = await query<{
    kendaraan: number;
    transaksi_hari_ini: number;
    area_terisi: number;
    area_kapasitas: number;
    pendapatan_hari_ini: string | number;
    user_aktif: number;
  }>(
    `select
       (select count(*) from tb_kendaraan)::int as kendaraan,
       (select count(*) from tb_transaksi where waktu_masuk >= $1 and waktu_masuk < $2)::int as transaksi_hari_ini,
       (select coalesce(sum(terisi), 0) from tb_area_parkir)::int as area_terisi,
       (select coalesce(sum(kapasitas), 0) from tb_area_parkir)::int as area_kapasitas,
       (select coalesce(sum(biaya_total), 0) from tb_transaksi
        where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::numeric as pendapatan_hari_ini,
       (select count(*) from tb_user where status_aktif)::int as user_aktif`,
    [start, end],
  );
  const row = result.rows[0];
  return {
    kendaraan: Number(row?.kendaraan ?? 0),
    transaksi_hari_ini: Number(row?.transaksi_hari_ini ?? 0),
    area_terisi: Number(row?.area_terisi ?? 0),
    area_kapasitas: Number(row?.area_kapasitas ?? 0),
    pendapatan_hari_ini: Number(row?.pendapatan_hari_ini ?? 0),
    user_aktif: Number(row?.user_aktif ?? 0),
  };
}

export type RingkasanPetugas = {
  sedang_parkir: number;
  area_terisi: number;
  area_kapasitas: number;
  selesai_hari_ini: number;
  pendapatan_hari_ini: number;
};

export async function getRingkasanPetugas(): Promise<RingkasanPetugas> {
  const [start, end] = rangeHariIni();
  const result = await query<{
    sedang_parkir: number;
    area_terisi: number;
    area_kapasitas: number;
    selesai_hari_ini: number;
    pendapatan_hari_ini: string | number;
  }>(
    `select
       (select count(*) from tb_transaksi where status = 'masuk')::int as sedang_parkir,
       (select coalesce(sum(terisi), 0) from tb_area_parkir)::int as area_terisi,
       (select coalesce(sum(kapasitas), 0) from tb_area_parkir)::int as area_kapasitas,
       (select count(*) from tb_transaksi where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::int as selesai_hari_ini,
       (select coalesce(sum(biaya_total), 0) from tb_transaksi
        where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::numeric as pendapatan_hari_ini`,
    [start, end],
  );
  const row = result.rows[0];
  return {
    sedang_parkir: Number(row?.sedang_parkir ?? 0),
    area_terisi: Number(row?.area_terisi ?? 0),
    area_kapasitas: Number(row?.area_kapasitas ?? 0),
    selesai_hari_ini: Number(row?.selesai_hari_ini ?? 0),
    pendapatan_hari_ini: Number(row?.pendapatan_hari_ini ?? 0),
  };
}

export type RingkasanOwner = {
  pendapatan_bulan_ini: number;
  transaksi_bulan_ini: number;
  rata_rata: number;
  kendaraan_aktif: number;
  total_kendaraan: number;
};

export async function getRingkasanOwner(): Promise<RingkasanOwner> {
  const [start, end] = rangeBulanIni();
  const result = await query<{
    pendapatan_bulan_ini: string | number;
    transaksi_bulan_ini: number;
    rata_rata: string | number;
    kendaraan_aktif: number;
    total_kendaraan: number;
  }>(
    `select
       (select coalesce(sum(biaya_total), 0) from tb_transaksi
        where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::numeric as pendapatan_bulan_ini,
       (select count(*) from tb_transaksi
        where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::int as transaksi_bulan_ini,
       (select coalesce(avg(biaya_total), 0) from tb_transaksi
        where status = 'keluar' and waktu_keluar >= $1 and waktu_keluar < $2)::numeric as rata_rata,
       (select count(*) from tb_transaksi where status = 'masuk')::int as kendaraan_aktif,
       (select count(*) from tb_kendaraan)::int as total_kendaraan`,
    [start, end],
  );
  const row = result.rows[0];
  return {
    pendapatan_bulan_ini: Number(row?.pendapatan_bulan_ini ?? 0),
    transaksi_bulan_ini: Number(row?.transaksi_bulan_ini ?? 0),
    rata_rata: Math.round(Number(row?.rata_rata ?? 0)),
    kendaraan_aktif: Number(row?.kendaraan_aktif ?? 0),
    total_kendaraan: Number(row?.total_kendaraan ?? 0),
  };
}
