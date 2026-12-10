import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Db, DbExecutor, DbQueryResult, DbRow } from "./types";

export type { Db, DbExecutor, DbQueryResult, DbRow } from "./types";

type DbState = { override: Db | null; initializing: Promise<Db> | null };

/**
 * Status koneksi disimpan di globalThis, bukan di variabel modul.
 * Modul ini bisa dimuat dua kali dengan specifier berbeda (mis. "./db" dari
 * kode aplikasi dan "./db/index.ts" dari berkas test saat memakai tsx).
 * Bila statusnya lokal per modul, setDatabaseForTests() dari test tidak
 * berlaku dan test ikut menulis ke database disk lokal.
 */
const globalScope = globalThis as unknown as { __ukkRplDbState?: DbState };
const state: DbState = (globalScope.__ukkRplDbState ??= { override: null, initializing: null });

export function setDatabaseForTests(db: Db | null): void {
  state.override = db;
  state.initializing = null;
}

/** Seed akun demo hanya untuk dev/test; di produksi mustahil, apa pun flag env-nya. */
function demoSeedAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

async function seedIfEmpty(db: Db): Promise<void> {
  const existing = await db.query<{ present: boolean }>(
    "select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'tb_user') as present",
  );
  if (existing.rows[0]?.present) return;

  const root = process.cwd();
  const schema = await readFile(path.join(root, "db", "schema.sql"), "utf8");
  await db.exec(schema);
  // Di produksi hanya skema; akun demo tidak pernah dibuat otomatis.
  if (demoSeedAllowed() && process.env.PARKIRIN_SKIP_SEED !== "1") {
    const seed = await readFile(path.join(root, "db", "seed.sql"), "utf8");
    await db.exec(seed);
  }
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

  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL wajib diisi di produksi; fallback PGlite hanya untuk dev/test.");
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { createPgliteDatabase } = await import("./pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  // PGlite hanya membuat folder terakhir; folder induknya dibuat lebih dulu agar
  // aplikasi tetap bisa dijalankan pada salinan fresh (belum ada .data/).
  await mkdir(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = createPgliteDatabase(client);
  await seedIfEmpty(db);
  return db;
}

async function getDatabase(): Promise<Db> {
  if (state.override) return state.override;
  if (!state.initializing) {
    state.initializing = createDatabase().catch((error) => {
      state.initializing = null;
      throw error;
    });
  }
  return state.initializing;
}

/** Query berparameter. Jangan pernah menyisipkan input pengguna ke dalam teks SQL. */
export function query<T = DbRow>(text: string, values: readonly unknown[] = []): Promise<DbQueryResult<T>> {
  return getDatabase().then((db) => db.query<T>(text, values));
}

export function withTransaction<T>(work: (tx: DbExecutor) => Promise<T>): Promise<T> {
  return getDatabase().then((db) => db.transaction(work));
}
