import { z } from "zod";
import type { Role, SessionUser, UserRow } from "@/lib/types";
import { catatAktivitas } from "../activity";
import { query, withTransaction } from "../db";
import type { DbExecutor } from "../db/types";
import { AppError, mapDbError } from "../errors";
import { assertActorRole } from "../auth";
import { parseInput, ROLE_VALUES } from "../validate";
import { hashPassword } from "../auth";

export const userCreateSchema = z.object({
  nama_lengkap: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(50, "Nama lengkap maksimal 50 karakter."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,50}$/, "Username 3–50 karakter: huruf kecil, angka, titik, garis bawah, atau strip."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(72, "Kata sandi maksimal 72 karakter."),
  role: z.enum(ROLE_VALUES),
  status_aktif: z.boolean().optional().default(true),
});

export const userUpdateSchema = z
  .object({
    nama_lengkap: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(50).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,50}$/, "Username 3–50 karakter: huruf kecil, angka, titik, garis bawah, atau strip.")
      .optional(),
    password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(72).optional(),
    role: z.enum(ROLE_VALUES).optional(),
    status_aktif: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Tidak ada perubahan yang dikirim.");

type UserDb = {
  id_user: number;
  nama_lengkap: string;
  username: string;
  role: Role;
  status_aktif: boolean;
};

function mapUser(row: UserDb): UserRow {
  return {
    id: Number(row.id_user),
    nama_lengkap: row.nama_lengkap,
    username: row.username,
    role: row.role,
    status_aktif: row.status_aktif,
  };
}

export async function listUsers(actor: SessionUser): Promise<UserRow[]> {
  assertActorRole(actor, "admin");
  const result = await query<UserDb>(
    "select id_user, nama_lengkap, username, role, status_aktif from tb_user order by case role when 'admin' then 1 when 'petugas' then 2 else 3 end, nama_lengkap",
  );
  return result.rows.map(mapUser);
}

async function countActiveAdmins(executor: DbExecutor): Promise<number> {
  const result = await executor.query<{ n: number }>(
    "select count(*)::int as n from tb_user where role = 'admin' and status_aktif = true",
  );
  return Number(result.rows[0]?.n ?? 0);
}

export async function createUser(actor: SessionUser, input: unknown): Promise<UserRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(userCreateSchema, input);
  try {
    return await withTransaction(async (tx) => {
      const result = await tx.query<UserDb>(
        `insert into tb_user (nama_lengkap, username, password, role, status_aktif)
         values ($1, $2, $3, $4, $5)
         returning id_user, nama_lengkap, username, role, status_aktif`,
        [data.nama_lengkap, data.username, hashPassword(data.password), data.role, data.status_aktif],
      );
      const user = mapUser(result.rows[0]);
      await catatAktivitas(tx, actor.id, `Tambah user ${user.username} (${user.role})`);
      return user;
    });
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  }
}

export async function updateUser(actor: SessionUser, id: number, input: unknown): Promise<UserRow> {
  assertActorRole(actor, "admin");
  const data = parseInput(userUpdateSchema, input);

  return withTransaction(async (tx) => {
    const currentResult = await tx.query<UserDb>(
      "select id_user, nama_lengkap, username, role, status_aktif from tb_user where id_user = $1 for update",
      [id],
    );
    const current = currentResult.rows[0];
    if (!current) throw new AppError(404, "TIDAK_DITEMUKAN", "User tidak ditemukan.");

    const nextRole = data.role ?? current.role;
    const nextActive = data.status_aktif ?? current.status_aktif;
    const losesAdmin = current.role === "admin" && current.status_aktif && (nextRole !== "admin" || !nextActive);
    if (losesAdmin) {
      if (id === actor.id) {
        throw new AppError(400, "AKUN_SENDIRI", "Anda tidak dapat menonaktifkan atau menurunkan peran akun sendiri.");
      }
      if ((await countActiveAdmins(tx)) <= 1) {
        throw new AppError(400, "ADMIN_TERAKHIR", "Harus ada minimal satu admin aktif.");
      }
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    if (data.nama_lengkap !== undefined) {
      values.push(data.nama_lengkap);
      sets.push(`nama_lengkap = $${values.length}`);
    }
    if (data.username !== undefined) {
      values.push(data.username);
      sets.push(`username = $${values.length}`);
    }
    if (data.password !== undefined) {
      values.push(hashPassword(data.password));
      sets.push(`password = $${values.length}`);
      // Cabut semua sesi lama saat kata sandi diganti.
      sets.push("session_version = session_version + 1");
    }
    if (data.role !== undefined) {
      values.push(data.role);
      sets.push(`role = $${values.length}`);
    }
    if (data.status_aktif !== undefined) {
      values.push(data.status_aktif);
      sets.push(`status_aktif = $${values.length}`);
    }
    values.push(id);
    const result = await tx.query<UserDb>(
      `update tb_user set ${sets.join(", ")} where id_user = $${values.length}
       returning id_user, nama_lengkap, username, role, status_aktif`,
      values,
    );
    const user = mapUser(result.rows[0]);
    const action =
      data.password !== undefined
        ? `Ubah user ${user.username} (kata sandi)`
        : `Ubah user ${user.username} (${user.role}, ${user.status_aktif ? "aktif" : "nonaktif"})`;
    await catatAktivitas(tx, actor.id, action);
    return user;
  }).catch((error) => {
    const mapped = mapDbError(error);
    if (mapped) throw mapped;
    throw error;
  });
}

export async function deleteUser(actor: SessionUser, id: number): Promise<void> {
  assertActorRole(actor, "admin");
  if (id === actor.id) {
    throw new AppError(400, "AKUN_SENDIRI", "Anda tidak dapat menghapus akun sendiri.");
  }
  try {
    await withTransaction(async (tx) => {
      const result = await tx.query<UserDb>(
        "delete from tb_user where id_user = $1 returning username",
        [id],
      );
      const row = result.rows[0];
      if (!row) throw new AppError(404, "TIDAK_DITEMUKAN", "User tidak ditemukan.");
      await catatAktivitas(tx, actor.id, `Hapus user ${row.username}`);
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const mapped = mapDbError(error);
    if (mapped?.code === "MASIH_DIPAKAI") {
      throw new AppError(409, "MASIH_DIPAKAI", "User ini punya riwayat transaksi dan tidak dapat dihapus; nonaktifkan saja.");
    }
    if (mapped) throw mapped;
    throw error;
  }
}
