import type { PGlite } from "@electric-sql/pglite";
import type { Db, DbExecutor, DbQueryResult, DbRow } from "./types";

/**
 * PGlite hanya punya satu koneksi. Semua operasi diserialkan lewat satu antrean
 * agar transaksi tidak saling menyisip; di dalam transaksi, query memakai
 * koneksi yang sama tanpa mengambil antrean lagi (mencegah deadlock).
 */
export function createPgliteDatabase(client: PGlite): Db {
  let tail: Promise<void> = Promise.resolve();

  function withLock<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work, work);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  const rawQuery = async <T = DbRow>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<DbQueryResult<T>> => {
    const result = await client.query<T>(text, [...values]);
    return { rows: result.rows, rowCount: result.affectedRows ?? null };
  };

  const executor: DbExecutor = {
    query: (text, values) => rawQuery(text, values),
  };

  return {
    query: (text, values) => withLock(() => rawQuery(text, values)),
    exec: (sql) =>
      withLock(async () => {
        await client.exec(sql);
      }),
    transaction: <T>(work: (tx: DbExecutor) => Promise<T>) =>
      withLock(async () => {
        await client.exec("BEGIN");
        try {
          const result = await work(executor);
          await client.exec("COMMIT");
          return result;
        } catch (error) {
          await client.exec("ROLLBACK").catch(() => undefined);
          throw error;
        }
      }),
    close: () => client.close(),
  };
}
