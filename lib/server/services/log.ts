import { z } from "zod";
import type { LogRow, Pagination, SessionUser } from "@/lib/types";
import { assertActorRole } from "../auth";
import { query } from "../db";
import { AppError } from "../errors";
import { dateString, parseInput } from "../validate";
import { daysAgoJakarta, todayJakarta } from "@/lib/format";

const logQuerySchema = z.object({
  dari: dateString.default(() => daysAgoJakarta(6)),
  sampai: dateString.default(() => todayJakarta()),
  id_user: z.coerce.number().int().positive().optional().nullable(),
  q: z.string().trim().max(100).optional().nullable(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

type LogDb = {
  id_log: number;
  id_user: number | null;
  nama_lengkap: string | null;
  username: string | null;
  aktivitas: string;
  waktu_aktivitas: string | Date;
};

export type HasilLog = {
  items: LogRow[];
  pagination: Pagination;
};

export async function listLog(actor: SessionUser, input: unknown): Promise<HasilLog> {
  assertActorRole(actor, "admin");
  const data = parseInput(logQuerySchema, input);
  if (data.dari > data.sampai) {
    throw new AppError(400, "RENTANG_TIDAK_VALID", "Tanggal awal tidak boleh melewati tanggal akhir.");
  }

  const conditions = [
    "l.waktu_aktivitas >= (($1::date)::timestamp at time zone 'Asia/Jakarta')",
    "l.waktu_aktivitas < ((($2::date + 1)::timestamp) at time zone 'Asia/Jakarta')",
  ];
  const values: unknown[] = [data.dari, data.sampai];

  if (data.id_user) {
    values.push(data.id_user);
    conditions.push(`l.id_user = $${values.length}`);
  }
  if (data.q) {
    values.push(`%${data.q}%`);
    conditions.push(`l.aktivitas ilike $${values.length}`);
  }
  const where = `where ${conditions.join(" and ")}`;

  const countResult = await query<{ n: number }>(
    `select count(*)::int as n from tb_log_aktivitas l ${where}`,
    values,
  );
  const total = Number(countResult.rows[0]?.n ?? 0);
  const offset = (data.page - 1) * data.limit;
  const listValues = [...values, data.limit, offset];

  const result = await query<LogDb>(
    `select l.id_log, l.id_user, u.nama_lengkap, u.username, l.aktivitas, l.waktu_aktivitas
     from tb_log_aktivitas l
     left join tb_user u on u.id_user = l.id_user
     ${where}
     order by l.waktu_aktivitas desc, l.id_log desc
     limit $${values.length + 1} offset $${values.length + 2}`,
    listValues,
  );

  return {
    items: result.rows.map((row) => ({
      id_log: Number(row.id_log),
      id_user: row.id_user == null ? null : Number(row.id_user),
      nama_lengkap: row.nama_lengkap,
      username: row.username,
      aktivitas: row.aktivitas,
      waktu_aktivitas:
        row.waktu_aktivitas instanceof Date
          ? row.waktu_aktivitas.toISOString()
          : new Date(row.waktu_aktivitas).toISOString(),
    })),
    pagination: {
      page: data.page,
      limit: data.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / data.limit)),
    },
  };
}
