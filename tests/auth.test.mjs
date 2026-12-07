import { buatDatabase, check, rejects, summary, assert, hitung } from "./helpers.mjs";
import {
  hashPassword,
  readSessionToken,
  sessionUserForToken,
  signIn,
  verifyPassword,
} from "../lib/server/auth.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

try {
  await check("login admin valid mengembalikan sesi bertanda tangan", async () => {
    const result = await signIn("admin", "Admin#2026");
    assert.equal(result.user.role, "admin");
    assert.equal(result.user.username, "admin");
    const payload = readSessionToken(result.token);
    assert.ok(payload);
    assert.equal(payload.id, result.user.id);
    assert.ok(payload.exp > Math.floor(Date.now() / 1000));
    const session = await sessionUserForToken(result.token);
    assert.equal(session?.id, result.user.id);
    assert.equal(session?.role, "admin");
  });

  await check("login petugas dan owner valid", async () => {
    assert.equal((await signIn("petugas", "Petugas#2026")).user.role, "petugas");
    assert.equal((await signIn("owner", "Owner#2026")).user.role, "owner");
  });

  await rejects(
    "kata sandi salah ditolak dengan pesan umum",
    () => signIn("admin", "salah"),
    (error) => error instanceof AppError && error.status === 401 && /Username atau kata sandi salah/.test(error.message),
  );

  await rejects(
    "username tidak dikenal ditolak dengan pesan yang sama",
    () => signIn("tidak-ada", "apa-saja"),
    (error) => error instanceof AppError && error.status === 401 && error.code === "INVALID_CREDENTIALS",
  );

  await check("user nonaktif tidak bisa login dan sesi lamanya gugur", async () => {
    const petugas = await signIn("petugas", "Petugas#2026");
    await db.query("update tb_user set status_aktif = false where username = 'petugas'");
    await assert.rejects(() => signIn("petugas", "Petugas#2026"), /Username atau kata sandi salah/);
    assert.equal(await sessionUserForToken(petugas.token), null);
    await db.query("update tb_user set status_aktif = true where username = 'petugas'");
  });

  await check("token yang diubah atau rusak ditolak", async () => {
    const { token } = await signIn("admin", "Admin#2026");
    const tampered = token.slice(0, -2) + (token.endsWith("aa") ? "bb" : "aa");
    assert.equal(readSessionToken(tampered), null);
    assert.equal(readSessionToken("bukan.token.valid"), null);
    assert.equal(readSessionToken(""), null);
    assert.equal(await sessionUserForToken(tampered), null);
  });

  await check("hash scrypt bukan plaintext dan verifikasinya benar", async () => {
    const hash = hashPassword("Rahasia#123");
    assert.ok(hash.startsWith("scrypt$"));
    assert.ok(!hash.includes("Rahasia#123"));
    assert.ok(hash.length <= 100);
    assert.equal(verifyPassword("Rahasia#123", hash), true);
    assert.equal(verifyPassword("salah", hash), false);
    assert.equal(verifyPassword("Rahasia#123", "bukan-hash"), false);
  });

  await check("setiap login sukses tercatat di tb_log_aktivitas", async () => {
    const before = await hitung(db, "select count(*)::int as n from tb_log_aktivitas");
    await signIn("owner", "Owner#2026");
    const after = await hitung(db, "select count(*)::int as n from tb_log_aktivitas");
    assert.equal(after, before + 1);
    const log = await db.query(
      "select aktivitas, id_user from tb_log_aktivitas order by id_log desc limit 1",
    );
    assert.match(log.rows[0].aktivitas, /Login sebagai owner/);
    const owner = await db.query("select id_user from tb_user where username = 'owner'");
    assert.equal(Number(log.rows[0].id_user), Number(owner.rows[0].id_user));
  });

  summary("Auth & sesi");
} finally {
  await ctx.close();
}
