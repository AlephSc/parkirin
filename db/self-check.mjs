import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { scryptSync, timingSafeEqual } from "node:crypto";

if (existsSync(".env") && typeof process.loadEnvFile === "function") process.loadEnvFile(".env");

const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
const seed = await readFile(new URL("./seed.sql", import.meta.url), "utf8");
const url = process.env.PARKIRIN_TEST_DATABASE_URL || process.env.DATABASE_URL;

let db;
let mode;
let close;

if (url) {
  const { Client } = await import("pg");
  const client = new Client({ connectionString: url });
  await client.connect();
  db = {
    query: (text, values = []) => client.query(text, [...values]),
    exec: (text) => client.query(text),
  };
  mode = "PostgreSQL";
  close = () => client.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite({
    initialMemory: 128 * 1024 * 1024,
    postgresqlconf: ["shared_buffers=2MB", "max_connections=4", "work_mem=1MB"],
  });
  db = {
    query: (text, values = []) => client.query(text, [...values]),
    exec: (text) => client.exec(text),
  };
  mode = "PGlite (in-memory)";
  close = () => client.close();
}

let checks = 0;
const ok = (label) => {
  checks += 1;
  console.log(`PASS ${label}`);
};

try {
  console.log(`Self-check database: ${mode}`);
  await db.exec("drop schema public cascade; create schema public;");
  assert.match(schema, /^--/, "schema.sql harus diawali komentar SQL");
  await db.exec(schema);
  await db.exec(seed);
  // Idempotensi: jalankan ulang keduanya.
  await db.exec(schema);
  await db.exec(seed);
  ok("schema.sql + seed.sql dapat dijalankan dua kali (idempoten)");

  const tables = await db.query(
    "select table_name from information_schema.tables where table_schema='public' order by table_name",
  );
  const names = tables.rows.map((row) => row.table_name);
  for (const table of ["tb_area_parkir", "tb_kendaraan", "tb_log_aktivitas", "tb_tarif", "tb_transaksi", "tb_user"]) {
    assert.ok(names.includes(table), `tabel ${table} tidak ada`);
  }
  ok("enam tabel utama tersedia");

  const counts = await db.query(`
    select
      (select count(*)::int from tb_user) as users,
      (select count(*)::int from tb_tarif) as tarif,
      (select count(*)::int from tb_area_parkir) as area,
      (select count(*)::int from tb_kendaraan) as kendaraan,
      (select count(*)::int from tb_transaksi) as transaksi,
      (select count(*)::int from tb_log_aktivitas) as log
  `);
  assert.deepEqual(counts.rows[0], { users: 3, tarif: 3, area: 3, kendaraan: 3, transaksi: 5, log: 0 });
  ok("seed dua kali tidak menggandakan data (3 user, 3 tarif, 3 area, 3 kendaraan, 5 transaksi)");

  const admin = await db.query("select password from tb_user where username='admin'");
  const [algorithm, salt, digest] = admin.rows[0].password.split("$");
  assert.equal(algorithm, "scrypt");
  assert.equal(digest.length, 64);
  const actual = scryptSync("Admin#2026", salt, 32);
  assert.ok(timingSafeEqual(actual, Buffer.from(digest, "hex")));
  ok("hash kata sandi admin seed cocok dengan scrypt dan bukan plaintext");

  const active = await db.query("select count(*)::int as n from tb_transaksi where status='masuk'");
  const area = await db.query(
    "select coalesce(sum(terisi),0)::int as terisi, coalesce(sum(kapasitas),0)::int as kapasitas from tb_area_parkir",
  );
  assert.equal(active.rows[0].n, area.rows[0].terisi);
  assert.ok(area.rows[0].terisi <= area.rows[0].kapasitas);
  ok("jumlah area terisi = transaksi aktif dan tidak melebihi kapasitas");

  await assert.rejects(
    db.query("insert into tb_user (nama_lengkap, username, password, role) values ('X','admin','x','admin')"),
    /tb_user_username_key|unique|duplicate/i,
  );
  ok("username unik ditolak database");

  await assert.rejects(
    db.query("insert into tb_kendaraan (plat_nomor, jenis_kendaraan) values ('B 1234 XYZ','mobil')"),
    /tb_kendaraan_plat_nomor_key|unique|duplicate/i,
  );
  ok("plat nomor unik ditolak database");

  await assert.rejects(
    db.query("insert into tb_user (nama_lengkap, username, password, role) values ('X','x-role','x','manajer')"),
    /check|constraint/i,
  );
  ok("role di luar admin/petugas/owner ditolak");

  await assert.rejects(
    db.query("update tb_tarif set tarif_per_jam = -1 where jenis_kendaraan='motor'"),
    /check|constraint/i,
  );
  ok("tarif negatif ditolak");

  await assert.rejects(
    db.query(
      `insert into tb_transaksi (id_kendaraan, waktu_masuk, id_tarif, status, id_user, id_area)
       values (1, now(), 1, 'keluar', 1, 1)`,
    ),
    /trx_keluar_lengkap|check|constraint/i,
  );
  ok("transaksi keluar tanpa waktu keluar/durasi/biaya ditolak");

  await assert.rejects(
    db.query(
      `insert into tb_transaksi (id_kendaraan, waktu_masuk, id_tarif, status, id_user, id_area)
       select id_kendaraan, now(), (select id_tarif from tb_tarif where jenis_kendaraan='motor'), 'masuk', 2,
              (select id_area from tb_area_parkir where nama_area='Area Motor')
       from tb_kendaraan where plat_nomor='D 5678 ABC'`,
    ),
    /uq_trx_aktif_kendaraan|unique|duplicate/i,
  );
  ok("kendaraan yang masih parkir tidak bisa masuk dua kali");

  await assert.rejects(
    db.query("delete from tb_area_parkir where nama_area='Area Motor'"),
    /foreign key|violates|restrict/i,
  );
  await assert.rejects(
    db.query("delete from tb_kendaraan where plat_nomor='B 1234 XYZ'"),
    /foreign key|violates|restrict/i,
  );
  await assert.rejects(
    db.query("delete from tb_user where username='petugas'"),
    /foreign key|violates|restrict/i,
  );
  ok("hapus area/kendaraan/user yang punya riwayat transaksi ditolak (restrict)");

  console.log(`\nSelf-check lulus: ${checks} pemeriksaan.`);
} finally {
  await close();
}
