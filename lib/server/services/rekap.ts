import { z } from "zod";
import type { RekapData, RekapKelompok, SessionUser } from "@/lib/types";
import { assertActorRole } from "../auth";
import { query } from "../db";
import { AppError } from "../errors";
import { dateString, parseInput } from "../validate";
import { mapTransaksi, type TrxDbRow } from "./transaksi-mapper";
import { monthStartJakarta, todayJakarta } from "@/lib/format";

const rekapSchema = z.object({
  dari: dateString.default(() => monthStartJakarta()),
  sampai: dateString.default(() => todayJakarta()),
  group: z.enum(["hari", "bulan"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type OpsiRekap = { dari: string; sampai: string; group?: "hari" | "bulan"; page: number; limit: number };

export async function getRekap(actor: SessionUser, input: unknown): Promise<RekapData> {
  assertActorRole(actor, "owner");
  const data = parseInput(rekapSchema, input);
  if (data.dari > data.sampai) {
    throw new AppError(400, "RENTANG_TIDAK_VALID", "Tanggal awal tidak boleh melewati tanggal akhir.");
  }

  const group: "hari" | "bulan" =
    data.group ??
    (new Date(data.sampai).getTime() - new Date(data.dari).getTime() > 62 * 86_400_000 ? "bulan" : "hari");

  const range = `
    t.status = 'keluar'
    and t.waktu_keluar >= (($1::date)::timestamp at time zone 'Asia/Jakarta')
    and t.waktu_keluar < ((($2::date + 1)::timestamp) at time zone 'Asia/Jakarta')
  `;

  const ringkasanResult = await query<{
    jumlah_transaksi: number;
    total_pendapatan: string | number;
    rata_rata: string | number;
    kendaraan_unik: number;
  }>(
    `select count(*)::int as jumlah_transaksi,
            coalesce(sum(t.biaya_total), 0)::numeric as total_pendapatan,
            coalesce(avg(t.biaya_total), 0)::numeric as rata_rata,
            count(distinct t.id_kendaraan)::int as kendaraan_unik
     from tb_transaksi t where ${range}`,
    [data.dari, data.sampai],
  );

  const periodeExpr =
    group === "bulan"
      ? "to_char(date_trunc('month', (t.waktu_keluar at time zone 'Asia/Jakarta')), 'YYYY-MM')"
      : "to_char((t.waktu_keluar at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD')";

  const kelompokResult = await query<{ periode: string; jumlah: number; pendapatan: string | number }>(
    `select ${periodeExpr} as periode,
            count(*)::int as jumlah,
            coalesce(sum(t.biaya_total), 0)::numeric as pendapatan
     from tb_transaksi t
     where ${range}
     group by 1 order by 1`,
    [data.dari, data.sampai],
  );

  const total = Number(ringkasanResult.rows[0]?.jumlah_transaksi ?? 0);
  const offset = (data.page - 1) * data.limit;

  const listResult = await query<TrxDbRow>(
    `select t.id_parkir, t.id_kendaraan, k.plat_nomor, k.jenis_kendaraan, k.pemilik,
            a.nama_area, t.waktu_masuk, t.waktu_keluar, tr.tarif_per_jam,
            t.durasi_jam, t.biaya_total, t.status, u.nama_lengkap as petugas, t.id_user
     from tb_transaksi t
     join tb_kendaraan k on k.id_kendaraan = t.id_kendaraan
     join tb_area_parkir a on a.id_area = t.id_area
     join tb_tarif tr on tr.id_tarif = t.id_tarif
     join tb_user u on u.id_user = t.id_user
     where ${range}
     order by t.waktu_keluar desc
     limit $3 offset $4`,
    [data.dari, data.sampai, data.limit, offset],
  );

  const ringkasan = ringkasanResult.rows[0];
  const kelompok: RekapKelompok[] = kelompokResult.rows.map((row) => ({
    periode: row.periode,
    jumlah: Number(row.jumlah),
    pendapatan: Number(row.pendapatan),
  }));

  return {
    ringkasan: {
      jumlah_transaksi: Number(ringkasan?.jumlah_transaksi ?? 0),
      total_pendapatan: Number(ringkasan?.total_pendapatan ?? 0),
      rata_rata: Math.round(Number(ringkasan?.rata_rata ?? 0)),
      kendaraan_unik: Number(ringkasan?.kendaraan_unik ?? 0),
    },
    kelompok,
    transaksi: listResult.rows.map(mapTransaksi),
    pagination: {
      page: data.page,
      limit: data.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / data.limit)),
    },
    dari: data.dari,
    sampai: data.sampai,
    group,
  };
}
