import { z } from "zod";
import type { AreaRow, SessionUser } from "@/lib/types";
import { catatAktivitas } from "../activity";
import { query, withTransaction } from "../db";
import { AppError, mapDbError } from "../errors";
import { assertActorRole } from "../auth";
import { parseInput } from "../validate";

const areaSchema = z
  .object({
    nama_area: z.string().trim().min(2, "Nama area minimal 2 karakter.").max(50, "Nama area maksimal 50 karakter."),
    kapasitas: z.coerce
      .number()
      .int("Kapasitas harus bilangan bulat.")
      .min(1, "Kapasitas minimal 1.")
      .max(10_000, "Kapasitas maksimal 10.000."),
    terisi: z.coerce.number().int("Jumlah terisi harus bilangan bulat.").min(0, "Jumlah terisi tidak boleh negatif.").default(0),
  })
  .refine((value) => value.terisi <= value.kapasitas, {
    message: "Jumlah terisi tidak boleh melebihi kapasitas.",
    path: ["terisi"],
  });

type AreaDb = { id_area: number; nama_area: string; kapasitas: number; terisi: number };

function mapArea(row: AreaDb): AreaRow {
  return {
    id_area: Number(row.id_area),
    nama_area: row.nama_area,
    kapasitas: Number(row.kapasitas),
    terisi: Number(row.terisi),
  };
}

export async function listArea(actor: SessionUser): Promise<AreaRow[]> {
  assertActorRole(actor, "admin");
  const result = await query<AreaDb>(
    "select id_area, nama_area, kapasitas, terisi from tb_area_parkir order by nama_area",
  );
  return result.rows.map(mapArea);
}

/** Dipakai dashboard petugas/admin dan form transaksi; hanya membaca. */
export async function listAreaPublik(): Promise<AreaRow[]> {
  const result = await query<AreaDb>(
    "select id_area, nama_area, kapasitas, terisi from tb_area_parkir order by nama_area",
  );
  return result.rows.map(mapArea);
}

export async function createArea(actor: SessionUser, input: unknown): Promise<AreaRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(areaSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<AreaDb>(
        `insert into tb_area_parkir (nama_area, kapasitas, terisi) values ($1, $2, $3)
         returning id_area, nama_area, kapasitas, terisi`,
        [data.nama_area, data.kapasitas, data.terisi],
      );
      const area = mapArea(result.rows[0]);
      await catatAktivitas(tx, actor.id, `Tambah area ${area.nama_area} (kapasitas ${area.kapasitas})`);
      return area;
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function updateArea(actor: SessionUser, id: number, input: unknown): Promise<AreaRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(areaSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<AreaDb>(
        `update tb_area_parkir set nama_area = $1, kapasitas = $2, terisi = $3
         where id_area = $4 returning id_area, nama_area, kapasitas, terisi`,
        [data.nama_area, data.kapasitas, data.terisi, id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Area tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Ubah area ${row.nama_area} (terisi ${data.terisi}/${data.kapasitas})`);
      return mapArea(row);
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function deleteArea(actor: SessionUser, id: number): Promise<void> {
  assertActorRole(actor, "admin");
  try {
    await withTransaction(async (tx) => {
      const result = await tx.query<AreaDb>(
        "delete from tb_area_parkir where id_area = $1 returning nama_area",
        [id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Area tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Hapus area ${row.nama_area}`);
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const mapped = mapDbError(error);
    if (mapped?.code === "MASIH_DIPAKAI") {
      throw new AppError(409, "MASIH_DIPAKAI", "Area ini sudah dipakai transaksi dan tidak dapat dihapus.");
    }
    if (mapped) throw mapped;
    throw error;
  }
}
