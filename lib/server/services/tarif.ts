import { z } from "zod";
import type { JenisKendaraan, SessionUser, TarifRow } from "@/lib/types";
import { catatAktivitas } from "../activity";
import { query, withTransaction } from "../db";
import { AppError, mapDbError } from "../errors";
import { assertActorRole } from "../auth";
import { JENIS_VALUES, parseInput } from "../validate";

const tarifSchema = z.object({
  jenis_kendaraan: z.enum(JENIS_VALUES),
  tarif_per_jam: z.coerce
    .number()
    .int("Tarif harus bilangan bulat rupiah.")
    .min(0, "Tarif tidak boleh negatif.")
    .max(100_000_000, "Tarif maksimal Rp100.000.000 per jam."),
});

type TarifDb = { id_tarif: number; jenis_kendaraan: JenisKendaraan; tarif_per_jam: string | number };

function mapTarif(row: TarifDb): TarifRow {
  return {
    id_tarif: Number(row.id_tarif),
    jenis_kendaraan: row.jenis_kendaraan,
    tarif_per_jam: Number(row.tarif_per_jam),
  };
}

export async function listTarif(actor: SessionUser): Promise<TarifRow[]> {
  assertActorRole(actor, "admin");
  const result = await query<TarifDb>(
    "select id_tarif, jenis_kendaraan, tarif_per_jam from tb_tarif order by case jenis_kendaraan when 'motor' then 1 when 'mobil' then 2 else 3 end",
  );
  return result.rows.map(mapTarif);
}

export async function createTarif(actor: SessionUser, input: unknown): Promise<TarifRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(tarifSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<TarifDb>(
        "insert into tb_tarif (jenis_kendaraan, tarif_per_jam) values ($1, $2) returning id_tarif, jenis_kendaraan, tarif_per_jam",
        [data.jenis_kendaraan, data.tarif_per_jam],
      );
      const row = mapTarif(result.rows[0]);
      await catatAktivitas(tx, actor.id, `Tambah tarif ${row.jenis_kendaraan} Rp${row.tarif_per_jam}/jam`);
      return row;
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function updateTarif(actor: SessionUser, id: number, input: unknown): Promise<TarifRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(tarifSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<TarifDb>(
        `update tb_tarif set jenis_kendaraan = $1, tarif_per_jam = $2
         where id_tarif = $3 returning id_tarif, jenis_kendaraan, tarif_per_jam`,
        [data.jenis_kendaraan, data.tarif_per_jam, id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Tarif tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Ubah tarif ${row.jenis_kendaraan} menjadi Rp${data.tarif_per_jam}/jam`);
      return mapTarif(row);
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function deleteTarif(actor: SessionUser, id: number): Promise<void> {
  assertActorRole(actor, "admin");
  try {
    await withTransaction(async (tx) => {
      const result = await tx.query<TarifDb>(
        "delete from tb_tarif where id_tarif = $1 returning jenis_kendaraan",
        [id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Tarif tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Hapus tarif ${row.jenis_kendaraan}`);
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const mapped = mapDbError(error);
    if (mapped?.code === "MASIH_DIPAKAI") {
      throw new AppError(409, "MASIH_DIPAKAI", "Tarif ini sudah dipakai transaksi dan tidak dapat dihapus.");
    }
    if (mapped) throw mapped;
    throw error;
  }
}
