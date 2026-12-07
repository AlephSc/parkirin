import { z } from "zod";
import type { Pagination, SessionUser, StatusTransaksi, StrukData, TransaksiRow } from "@/lib/types";
import { catatAktivitas } from "../activity";
import { assertActorRole } from "../auth";
import { query, withTransaction } from "../db";
import { AppError, mapDbError } from "../errors";
import { JENIS_VALUES, parseInput } from "../validate";
import { isoTimestamp, mapTransaksi, type TrxDbRow } from "./transaksi-mapper";

const masukSchema = z
  .object({
    id_area: z.coerce.number().int("Area tidak valid.").positive("Pilih area parkir."),
    id_kendaraan: z.coerce.number().int().positive().optional().nullable(),
    plat_nomor: z.string().trim().toUpperCase().max(15, "Plat nomor maksimal 15 karakter.").optional().nullable(),
    jenis_kendaraan: z.enum(JENIS_VALUES).optional().nullable(),
    warna: z.string().trim().max(20, "Warna maksimal 20 karakter.").optional().nullable(),
    pemilik: z.string().trim().max(100, "Nama pemilik maksimal 100 karakter.").optional().nullable(),
  })
  .refine((value) => !!value.id_kendaraan || (!!value.plat_nomor && !!value.jenis_kendaraan), {
    message: "Pilih kendaraan terdaftar, atau isi plat nomor dan jenis kendaraan baru.",
    path: ["id_kendaraan"],
  })
  .refine((value) => !value.plat_nomor || /^[A-Z0-9 ]{3,15}$/.test(value.plat_nomor), {
    message: "Plat nomor hanya boleh huruf, angka, dan spasi (3–15 karakter).",
    path: ["plat_nomor"],
  });

const TRX_SELECT = `
  select t.id_parkir, t.id_kendaraan, k.plat_nomor, k.jenis_kendaraan, k.pemilik, k.warna,
         a.nama_area, t.waktu_masuk, t.waktu_keluar, tr.tarif_per_jam,
         t.durasi_jam, t.biaya_total, t.status, u.nama_lengkap as petugas, t.id_user
  from tb_transaksi t
  join tb_kendaraan k on k.id_kendaraan = t.id_kendaraan
  join tb_area_parkir a on a.id_area = t.id_area
  join tb_tarif tr on tr.id_tarif = t.id_tarif
  join tb_user u on u.id_user = t.id_user
`;

export type HasilMasuk = { id_parkir: number; plat_nomor: string; nama_area: string; waktu_masuk: string };

export async function createMasuk(actor: SessionUser, input: unknown): Promise<HasilMasuk> {
  assertActorRole(actor, "petugas");
  const data = parseInput(masukSchema, input);

  try {
    return await withTransaction(async (tx) => {
      const areaResult = await tx.query<{ id_area: number; nama_area: string; kapasitas: number; terisi: number }>(
        "select id_area, nama_area, kapasitas, terisi from tb_area_parkir where id_area = $1 for update",
        [data.id_area],
      );
      const area = areaResult.rows[0];
      if (!area) throw new AppError(404, "AREA_TIDAK_ADA", "Area parkir tidak ditemukan.");
      if (Number(area.terisi) >= Number(area.kapasitas)) {
        throw new AppError(409, "AREA_PENUH", `Area ${area.nama_area} sudah penuh (${area.terisi}/${area.kapasitas}).`);
      }

      let kendaraan: { id_kendaraan: number; plat_nomor: string; jenis_kendaraan: string } | undefined;

      if (data.id_kendaraan) {
        const found = await tx.query<{ id_kendaraan: number; plat_nomor: string; jenis_kendaraan: string }>(
          "select id_kendaraan, plat_nomor, jenis_kendaraan from tb_kendaraan where id_kendaraan = $1",
          [data.id_kendaraan],
        );
        kendaraan = found.rows[0];
        if (!kendaraan) throw new AppError(404, "KENDARAAN_TIDAK_ADA", "Kendaraan tidak ditemukan.");
      } else {
        const plat = (data.plat_nomor || "").replace(/\s+/g, " ").trim().toUpperCase();
        const existing = await tx.query<{ id_kendaraan: number }>(
          "select id_kendaraan from tb_kendaraan where plat_nomor = $1",
          [plat],
        );
        if (existing.rows[0]) {
          throw new AppError(409, "PLAT_SUDAH_ADA", "Plat nomor sudah terdaftar. Pilih kendaraan itu dari daftar.");
        }
        const inserted = await tx.query<{ id_kendaraan: number; plat_nomor: string; jenis_kendaraan: string }>(
          `insert into tb_kendaraan (plat_nomor, jenis_kendaraan, warna, pemilik, id_user)
           values ($1, $2, $3, $4, $5)
           returning id_kendaraan, plat_nomor, jenis_kendaraan`,
          [plat, data.jenis_kendaraan, data.warna || null, data.pemilik || null, actor.id],
        );
        kendaraan = inserted.rows[0];
      }

      const active = await tx.query<{ id_parkir: number }>(
        "select id_parkir from tb_transaksi where id_kendaraan = $1 and status = 'masuk' limit 1",
        [kendaraan.id_kendaraan],
      );
      if (active.rows[0]) {
        throw new AppError(409, "SUDAH_PARKIR", `Kendaraan ${kendaraan.plat_nomor} masih berada di area parkir.`);
      }

      const tarif = await tx.query<{ id_tarif: number }>(
        "select id_tarif from tb_tarif where jenis_kendaraan = $1 limit 1",
        [kendaraan.jenis_kendaraan],
      );
      if (!tarif.rows[0]) {
        throw new AppError(409, "TARIF_BELUM_ADA", `Tarif untuk jenis ${kendaraan.jenis_kendaraan} belum diatur admin.`);
      }

      const trx = await tx.query<{ id_parkir: number; waktu_masuk: string | Date }>(
        `insert into tb_transaksi (id_kendaraan, waktu_masuk, id_tarif, status, id_user, id_area)
         values ($1, now(), $2, 'masuk', $3, $4)
         returning id_parkir, waktu_masuk`,
        [kendaraan.id_kendaraan, tarif.rows[0].id_tarif, actor.id, data.id_area],
      );

      const updated = await tx.query<{ terisi: number }>(
        "update tb_area_parkir set terisi = terisi + 1 where id_area = $1 and terisi < kapasitas returning terisi",
        [data.id_area],
      );
      if (!updated.rows[0]) {
        throw new AppError(409, "AREA_PENUH", "Area parkir baru saja penuh. Coba area lain.");
      }

      await catatAktivitas(tx, actor.id, `Transaksi masuk ${kendaraan.plat_nomor} di ${area.nama_area}`);

      return {
        id_parkir: Number(trx.rows[0].id_parkir),
        plat_nomor: kendaraan.plat_nomor,
        nama_area: area.nama_area,
        waktu_masuk: isoTimestamp(trx.rows[0].waktu_masuk) ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export type HasilKeluar = {
  id_parkir: number;
  plat_nomor: string;
  durasi_jam: number;
  tarif_per_jam: number;
  biaya_total: number;
  waktu_keluar: string;
};

/**
 * Hitung biaya: ceil(selisih jam) dengan minimum 1 jam.
 * Asumsi terbuka ada di docs/PRD.md.
 */
export function hitungBiaya(waktuMasuk: Date, waktuKeluar: Date, tarifPerJam: number) {
  const selisihMs = waktuKeluar.getTime() - waktuMasuk.getTime();
  if (!Number.isFinite(selisihMs) || selisihMs < 0) {
    throw new AppError(400, "WAKTU_TIDAK_VALID", "Waktu keluar tidak boleh sebelum waktu masuk.");
  }
  const durasi_jam = Math.max(1, Math.ceil(selisihMs / 3_600_000));
  return { durasi_jam, biaya_total: Math.round(tarifPerJam) * durasi_jam };
}

export async function createKeluar(
  actor: SessionUser,
  id: number,
  waktuKeluar?: Date | string,
): Promise<HasilKeluar> {
  assertActorRole(actor, "petugas");
  const keluarDate = waktuKeluar ? new Date(waktuKeluar) : new Date();
  if (Number.isNaN(keluarDate.getTime())) {
    throw new AppError(400, "WAKTU_TIDAK_VALID", "Waktu keluar tidak valid.");
  }

  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<{
        id_parkir: number;
        id_area: number;
        waktu_masuk: string | Date;
        status: StatusTransaksi;
        tarif_per_jam: string | number;
        plat_nomor: string;
      }>(
        `select t.id_parkir, t.id_area, t.waktu_masuk, t.status, tr.tarif_per_jam, k.plat_nomor
         from tb_transaksi t
         join tb_tarif tr on tr.id_tarif = t.id_tarif
         join tb_kendaraan k on k.id_kendaraan = t.id_kendaraan
         where t.id_parkir = $1
         for update of t`,
        [id],
      );
      const trx = result.rows[0];
      if (!trx) throw new AppError(404, "TIDAK_DITEMUKAN", "Transaksi tidak ditemukan.");
      if (trx.status !== "masuk") {
        throw new AppError(409, "SUDAH_KELUAR", "Transaksi ini sudah tercatat keluar.");
      }

      const masukDate = trx.waktu_masuk instanceof Date ? trx.waktu_masuk : new Date(trx.waktu_masuk);
      const { durasi_jam, biaya_total } = hitungBiaya(masukDate, keluarDate, Number(trx.tarif_per_jam));

      const updated = await tx.query<{ id_parkir: number }>(
        `update tb_transaksi
         set waktu_keluar = $1, durasi_jam = $2, biaya_total = $3, status = 'keluar'
         where id_parkir = $4 and status = 'masuk'
         returning id_parkir`,
        [keluarDate.toISOString(), durasi_jam, biaya_total, id],
      );
      if (!updated.rows[0]) {
        throw new AppError(409, "SUDAH_KELUAR", "Transaksi ini sudah tercatat keluar.");
      }

      const area = await tx.query<{ terisi: number }>(
        "update tb_area_parkir set terisi = terisi - 1 where id_area = $1 and terisi > 0 returning terisi",
        [trx.id_area],
      );
      if (!area.rows[0]) {
        throw new AppError(409, "DATA_AREA_TIDAK_KONSISTEN", "Jumlah terisi area tidak konsisten. Hubungi admin.");
      }

      await catatAktivitas(tx, actor.id, `Transaksi keluar ${trx.plat_nomor} selama ${durasi_jam} jam`);

      return {
        id_parkir: Number(trx.id_parkir),
        plat_nomor: trx.plat_nomor,
        durasi_jam,
        tarif_per_jam: Number(trx.tarif_per_jam),
        biaya_total,
        waktu_keluar: keluarDate.toISOString(),
      };
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function getStruk(actor: SessionUser, id: number): Promise<StrukData> {
  assertActorRole(actor, "petugas");
  const result = await query<TrxDbRow>(`${TRX_SELECT} where t.id_parkir = $1 limit 1`, [id]);
  const row = result.rows[0];
  if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "Transaksi tidak ditemukan.");
  if (row.status !== "keluar") {
    throw new AppError(409, "BELUM_KELUAR", "Struk hanya dapat dicetak setelah kendaraan keluar.");
  }
  return {
    ...mapTransaksi(row),
    warna: row.warna ?? null,
    nama_petugas: row.petugas,
    dicetak_pada: new Date().toISOString(),
  };
}

export type DaftarTransaksi = {
  items: TransaksiRow[];
  pagination: Pagination;
  aktif: number;
};

export async function listTransaksiPetugas(
  actor: SessionUser,
  options: { status?: StatusTransaksi | null; page: number; limit: number },
): Promise<DaftarTransaksi> {
  assertActorRole(actor, "petugas");
  const { status, page, limit } = options;
  const offset = (page - 1) * limit;
  const where = status ? "where t.status = $1" : "";
  const values: unknown[] = status ? [status] : [];

  const countResult = await query<{ n: number }>(
    `select count(*)::int as n from tb_transaksi t ${where}`,
    values,
  );
  const total = Number(countResult.rows[0]?.n ?? 0);

  const listValues = [...values, limit, offset];
  const rows = await query<TrxDbRow>(
    `${TRX_SELECT} ${where}
     order by case when t.status = 'masuk' then 0 else 1 end, t.waktu_masuk desc
     limit $${values.length + 1} offset $${values.length + 2}`,
    listValues,
  );

  const aktifResult = await query<{ n: number }>(
    "select count(*)::int as n from tb_transaksi where status = 'masuk'",
  );

  return {
    items: rows.rows.map(mapTransaksi),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    aktif: Number(aktifResult.rows[0]?.n ?? 0),
  };
}

/** Ringkasan untuk dashboard admin/petugas (baca saja). */
export async function listTransaksiTerbaru(limit = 6): Promise<TransaksiRow[]> {
  const rows = await query<TrxDbRow>(
    `${TRX_SELECT} order by t.waktu_masuk desc limit $1`,
    [limit],
  );
  return rows.rows.map(mapTransaksi);
}

export async function getTransaksiRingkas(id: number): Promise<TransaksiRow | null> {
  const rows = await query<TrxDbRow>(`${TRX_SELECT} where t.id_parkir = $1 limit 1`, [id]);
  return rows.rows[0] ? mapTransaksi(rows.rows[0]) : null;
}
