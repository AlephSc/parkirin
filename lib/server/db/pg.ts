import { Pool } from "pg";
import type { Db, DbQueryResult, DbRow } from "./types";

declare global {
  var __parkirinPgPool: Pool | undefined;
}

export function createPgDatabase(connectionString: string): Db {
  const pool =
    globalThis.__parkirinPgPool ??
    new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    });
  globalThis.__parkirinPgPool = pool;

  return {
    async query<T = DbRow>(text: string, values: readonly unknown[] = []): Promise<DbQueryResult<T>> {
      const result = await pool.query(text, [...values]);
      return { rows: result.rows as T[], rowCount: result.rowCount };
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
    async transaction<T>(work: (tx: { query: Db["query"] }) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tx = {
          query: async <R = DbRow>(text: string, values: readonly unknown[] = []): Promise<DbQueryResult<R>> => {
            const result = await client.query(text, [...values]);
            return { rows: result.rows as R[], rowCount: result.rowCount };
          },
        };
        const result = await work(tx);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async close(): Promise<void> {
      await pool.end();
      globalThis.__parkirinPgPool = undefined;
    },
  };
}
