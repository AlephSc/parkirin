import { buatDatabase, check, summary, ambilAktor, assert } from "./helpers.mjs";
import { listUsers, createUser } from "../lib/server/services/users.ts";
import { listTarif, createTarif } from "../lib/server/services/tarif.ts";
import { listArea, createArea } from "../lib/server/services/area.ts";
import { listKendaraan, createKendaraan } from "../lib/server/services/kendaraan.ts";
import { createMasuk, createKeluar, getStruk, listTransaksiPetugas } from "../lib/server/services/transaksi.ts";
import { getRekap } from "../lib/server/services/rekap.ts";
import { listLog } from "../lib/server/services/log.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const admin = await ambilAktor(db, "admin");
const petugas = await ambilAktor(db, "petugas");
const owner = await ambilAktor(db, "owner");

const forbidden = (error) => error instanceof AppError && error.status === 403;

try {
  await check("admin dapat membaca seluruh daftar yang menjadi haknya", async () => {
    assert.equal((await listUsers(admin)).length, 3);
    assert.equal((await listTarif(admin)).length, 3);
    assert.equal((await listArea(admin)).length, 3);
    assert.equal((await listKendaraan(admin)).length, 3);
    assert.equal((await listLog(admin, {})).items.length, 0);
  });

  await check("petugas dan owner ditolak pada CRUD admin", async () => {
    for (const actor of [petugas, owner]) {
      await assert.rejects(() => listUsers(actor), forbidden);
      await assert.rejects(() => createUser(actor, { nama_lengkap: "X", username: "xx", password: "123456", role: "admin" }), forbidden);
      await assert.rejects(() => listTarif(actor), forbidden);
      await assert.rejects(() => createTarif(actor, { jenis_kendaraan: "motor", tarif_per_jam: 1 }), forbidden);
      await assert.rejects(() => listArea(actor), forbidden);
      await assert.rejects(() => createArea(actor, { nama_area: "X", kapasitas: 1, terisi: 0 }), forbidden);
      await assert.rejects(() => listKendaraan(actor), forbidden);
      await assert.rejects(() => createKendaraan(actor, { plat_nomor: "B 1 X", jenis_kendaraan: "mobil" }), forbidden);
      await assert.rejects(() => listLog(actor, {}), forbidden);
    }
  });

  await check("admin dan owner ditolak pada transaksi petugas", async () => {
    for (const actor of [admin, owner]) {
      await assert.rejects(() => createMasuk(actor, { id_area: 1, id_kendaraan: 1 }), forbidden);
      await assert.rejects(() => createKeluar(actor, 1), forbidden);
      await assert.rejects(() => getStruk(actor, 1), forbidden);
      await assert.rejects(() => listTransaksiPetugas(actor, { page: 1, limit: 10 }), forbidden);
    }
  });

  await check("rekap hanya untuk owner", async () => {
    for (const actor of [admin, petugas]) {
      await assert.rejects(() => getRekap(actor, { dari: "2026-12-01", sampai: "2026-12-07", page: 1, limit: 10 }), forbidden);
    }
    const rekap = await getRekap(owner, { dari: "2026-12-01", sampai: "2026-12-07", page: 1, limit: 10 });
    assert.ok(rekap.ringkasan.jumlah_transaksi >= 3);
  });

  await check("aktor tanpa sesi ditolak 401", async () => {
    await assert.rejects(
      () => listUsers(null),
      (error) => error instanceof AppError && error.status === 401,
    );
    await assert.rejects(
      () => getRekap({ id: 99, nama_lengkap: "X", username: "x", role: "petugas" }, {}),
      forbidden,
    );
  });

  summary("Otorisasi server-side per peran");
} finally {
  await ctx.close();
}
