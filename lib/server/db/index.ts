import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Db, DbExecutor, DbQueryResult, DbRow } from "./types";

export type { Db, DbExecutor, DbQueryResult, DbRow } from "./types";

let override: Db | null = null;
let initializing: Promise<Db> | null = null;

export function setDatabaseForTests(db: Db | null): void {
  override = db;
  initializing = null;
}

async function seedIfEmpty(db: Db): Promise<void> {
  const existing = await db.query<{ present: boolean }>(
    "select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'tb_user') as present",
  );
  if (existing.rows[0]?.present) return;

  const root = process.cwd();
  const schema = await readFile(path.join(root, "db", "schema.sql"), "utf8");
  const seed = await readFile(path.join(root, "db", "seed.sql"), "utf8");
  await db.exec(schema);
  if (process.env.PARKIRIN_SKIP_SEED !== "1") await db.exec(seed);
}

async function createDatabase(): Promise<Db> {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    const { createPgDatabase } = await import("./pg");
    const db = createPgDatabase(connectionString);
    // Di PostgreSQL produksi, skema dimigrasikan eksplisit dengan psql.
    if (process.env.PARKIRIN_AUTO_SCHEMA === "1") await seedIfEmpty(db);
    return db;
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { createPgliteDatabase } = await import("./pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  const client = new PGlite(dir);
  const db = createPgliteDatabase(client);
  await seedIfEmpty(db);
  return db;
}

async function getDatabase(): Promise<Db> {
  if (override) return override;
  if (!initializing) {
    initializing = createDatabase().catch((error) => {
      initializing = null;
      throw error;
    });
  }
  return initializing;
}

/** Query berparameter. Jangan pernah menyisipkan input pengguna ke dalam teks SQL. */
export function query<T = DbRow>(text: string, values: readonly unknown[] = []): Promise<DbQueryResult<T>> {
  return getDatabase().then((db) => db.query<T>(text, values));
}

export function withTransaction<T>(work: (tx: DbExecutor) => Promise<T>): Promise<T> {
  return getDatabase().then((db) => db.transaction(work));
}
