import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { createPgliteDatabase } from "../lib/server/db/pglite.ts";
import { createPgDatabase } from "../lib/server/db/pg.ts";
import { setDatabaseForTests } from "../lib/server/db/index.ts";

// Muat .env bila ada (mis. DATABASE_URL PostgreSQL lokal). Tanpa .env, tes
// otomatis memakai PGlite in-memory sehingga tetap portabel.
if (existsSync(".env") && typeof process.loadEnvFile === "function") process.loadEnvFile(".env");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = await readFile(path.join(root, "db/schema.sql"), "utf8");
const seedSql = await readFile(path.join(root, "db/seed.sql"), "utf8");

/**
 * PostgreSQL dipakai bila PARKIRIN_TEST_DATABASE_URL / DATABASE_URL diset.
 * Tanpa itu, tes memakai PGlite in-memory (portabel, tanpa server).
 */
export async function buatDatabase() {
  const url = process.env.PARKIRIN_TEST_DATABASE_URL || process.env.DATABASE_URL;
  let db;
  let mode;

  if (url) {
    db = createPgDatabase(url);
    mode = "PostgreSQL";
    await db.exec("drop schema public cascade; create schema public;");
  } else {
    const client = new PGlite({
      initialMemory: 128 * 1024 * 1024,
      postgresqlconf: ["shared_buffers=2MB", "max_connections=4", "work_mem=1MB"],
    });
    db = createPgliteDatabase(client);
    mode = "PGlite";
  }

  await db.exec(schemaSql);
  await db.exec(seedSql);
  setDatabaseForTests(db);

  return {
    db,
    mode,
    async reset() {
      if (url) {
        await db.exec("drop schema public cascade; create schema public;");
      } else {
        await db.exec("drop schema public cascade; create schema public;");
      }
      await db.exec(schemaSql);
      await db.exec(seedSql);
    },
    async close() {
      setDatabaseForTests(null);
      await db.close();
    },
  };
}

let passed = 0;

export async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

export async function rejects(name, fn, pattern) {
  await assert.rejects(fn, pattern);
  passed += 1;
  console.log(`PASS ${name}`);
}

export function summary(suite) {
  console.log(`\n${suite}: ${passed} pemeriksaan lulus.`);
}

export async function ambilAktor(db, username) {
  const result = await db.query(
    "select id_user, nama_lengkap, username, role from tb_user where username = $1",
    [username],
  );
  const row = result.rows[0];
  if (!row) throw new Error(`Aktor ${username} tidak ada`);
  return {
    id: Number(row.id_user),
    nama_lengkap: row.nama_lengkap,
    username: row.username,
    role: row.role,
  };
}

export async function hitung(db, sql, values = []) {
  const result = await db.query(sql, values);
  return Number(result.rows[0]?.n ?? 0);
}

export { assert };
