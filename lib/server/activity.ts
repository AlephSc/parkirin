import type { DbExecutor } from "./db/types";

/**
 * Tulis jejak audit. `executor` bisa berupa koneksi transaksi agar log ikut
 * rollback bila aksi utamanya gagal.
 */
export async function catatAktivitas(
  executor: DbExecutor,
  idUser: number | null,
  aktivitas: string,
): Promise<void> {
  await executor.query(
    "insert into tb_log_aktivitas (id_user, aktivitas) values ($1, $2)",
    [idUser, aktivitas.slice(0, 100)],
  );
}
