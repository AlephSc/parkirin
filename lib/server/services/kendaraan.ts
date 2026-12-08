import { z } from "zod";
import type { KendaraanRow, SessionUser } from "@/lib/types";
import { catatAktivitas } from "../activity";
import { query, withTransaction } from "../db";
import { AppError, mapDbError } from "../errors";
import { assertActorRole } from "../auth";
import { JENIS_VALUES, parseInput } from "../validate";

const kendaraanSchema = z.object({
  plat_nomor: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, "Plat nomor minimal 3 karakter.")
    .max(15, "Plat nomor maksimal 15 karakter.")
    .regex(/^[A-Z0-9 ]+$/, "Plat nomor hanya boleh huruf, angka, dan spasi."),
  jenis_kendaraan: z.enum(JENIS_VALUES),
  warna: z.string().trim().max(20, "Warna maksimal 20 karakter.").optional().nullable(),
  pemilik: z.string().trim().max(100, "Nama pemilik maksimal 100 karakter.").optional().nullable(),
});

type KendaraanDb = {
  id_kendaraan: number;
  plat_nomor: string;
  jenis_kendaraan: string;
  warna: string | null;
  pemilik: string | null;
  id_user: number | null;
};

function mapKendaraan(row: KendaraanDb): KendaraanRow {
  return {
    id_kendaraan: Number(row.id_kendaraan),
    plat_nomor: row.plat_nomor,
    jenis_kendaraan: row.jenis_kendaraan,
    warna: row.warna,
    pemilik: row.pemilik,
    id_user: row.id_user == null ? null : Number(row.id_user),
  };
}

function normalizePlat(value: string): string {
  return value.replace(/\s+/g, " ").trim().toUpperCase();
}

export async function listKendaraan(actor: SessionUser, limit = 500): Promise<KendaraanRow[]> {
  assertActorRole(actor, "admin");
  const result = await query<KendaraanDb>(
    "select id_kendaraan, plat_nomor, jenis_kendaraan, warna, pemilik, id_user from tb_kendaraan order by plat_nomor limit $1",
    [limit],
  );
  return result.rows.map(mapKendaraan);
}

/** Untuk form transaksi petugas: semua kendaraan + penanda sedang parkir. */
export async function listKendaraanUntukPetugas(limit = 500): Promise<(KendaraanRow & { sedang_parkir: boolean })[]> {
  const result = await query<KendaraanDb & { sedang_parkir: boolean }>(
    `select k.id_kendaraan, k.plat_nomor, k.jenis_kendaraan, k.warna, k.pemilik, k.id_user,
            exists (select 1 from tb_transaksi t where t.id_kendaraan = k.id_kendaraan and t.status = 'masuk') as sedang_parkir
     from tb_kendaraan k order by k.plat_nomor limit $1`,
    [limit],
  );
  return result.rows.map((row) => ({ ...mapKendaraan(row), sedang_parkir: row.sedang_parkir }));
}

export async function createKendaraan(actor: SessionUser, input: unknown): Promise<KendaraanRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(kendaraanSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<KendaraanDb>(
        `insert into tb_kendaraan (plat_nomor, jenis_kendaraan, warna, pemilik, id_user)
         values ($1, $2, $3, $4, $5)
         returning id_kendaraan, plat_nomor, jenis_kendaraan, warna, pemilik, id_user`,
        [normalizePlat(data.plat_nomor), data.jenis_kendaraan, data.warna || null, data.pemilik || null, actor.id],
      );
      const row = mapKendaraan(result.rows[0]);
      await catatAktivitas(tx, actor.id, `Tambah kendaraan ${row.plat_nomor} (${row.jenis_kendaraan})`);
      return row;
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function updateKendaraan(actor: SessionUser, id: number, input: unknown): Promise<KendaraanRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(kendaraanSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<KendaraanDb>(
        `update tb_kendaraan set plat_nomor = $1, jenis_kendaraan = $2, warna = $3, pemilik = $4
         where id_kendaraan = $5
         returning id_kendaraan, plat_nomor, jenis_kendaraan, warna, pemilik, id_user`,
        [normalizePlat(data.plat_nomor), data.jenis_kendaraan, data.warna || null, data.pemilik || null, id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Kendaraan tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Ubah kendaraan ${row.plat_nomor} (${row.jenis_kendaraan})`);
      return mapKendaraan(row);
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function deleteKendaraan(actor: SessionUser, id: number): Promise<void> {
  assertActorRole(actor, "admin");
  try {
    await withTransaction(async (tx) => {
      const result = await tx.query<KendaraanDb>(
        "delete from tb_kendaraan where id_kendaraan = $1 returning plat_nomor",
        [id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Kendaraan tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Hapus kendaraan ${row.plat_nomor}`);
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const mapped = mapDbError(error);
    if (mapped?.code === "MASIH_DIPAKAI") {
      throw new AppError(409, "MASIH_DIPAKAI", "Kendaraan ini punya riwayat transaksi dan tidak dapat dihapus.");
    }
    if (mapped) throw mapped;
    throw error;
  }
}
