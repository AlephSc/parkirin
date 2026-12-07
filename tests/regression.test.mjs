import { buatDatabase, check, rejects, summary, ambilAktor, assert } from "./helpers.mjs";
import { rangeBulanUntuk } from "../lib/server/services/dashboard.ts";
import { listLog } from "../lib/server/services/log.ts";
import { deleteUser } from "../lib/server/services/users.ts";
import { deleteTarif } from "../lib/server/services/tarif.ts";
import { deleteArea } from "../lib/server/services/area.ts";
import { deleteKendaraan } from "../lib/server/services/kendaraan.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const admin = await ambilAktor(db, "admin");
const petugas = await ambilAktor(db, "petugas");

try {
  await check("rangeBulanUntuk menghitung batas bulan Desember, Februari, dan Maret dengan tepat di +07:00", async () => {
    const [decStart, decEnd] = rangeBulanUntuk("2026-12");
    assert.equal(decStart.toISOString(), "2026-11-30T17:00:00.000Z");
    assert.equal(decEnd.toISOString(), "2026-12-31T17:00:00.000Z");

    const [febStart, febEnd] = rangeBulanUntuk("2026-02");
    assert.equal(febStart.toISOString(), "2026-01-31T17:00:00.000Z");
    assert.equal(febEnd.toISOString(), "2026-02-28T17:00:00.000Z");

    const [marStart, marEnd] = rangeBulanUntuk("2026-03");
    assert.equal(marStart.toISOString(), "2026-02-28T17:00:00.000Z");
    assert.equal(marEnd.toISOString(), "2026-03-31T17:00:00.000Z");
  });

  await rejects(
    "listLog menolak tanggal kalender tidak valid (2026-02-31) dengan AppError 400 VALIDASI",
    () => listLog(admin, { dari: "2026-02-31", sampai: "2026-03-01", page: 1, limit: 10 }),
    (error) => error instanceof AppError && error.status === 400 && error.code === "VALIDASI",
  );

  await rejects(
    "deleteUser yang bertransaksi melempar pesan kontekstual MASIH_DIPAKAI",
    () => deleteUser(admin, petugas.id),
    (error) =>
      error instanceof AppError &&
      error.status === 409 &&
      error.code === "MASIH_DIPAKAI" &&
      /User ini punya riwayat transaksi/.test(error.message),
  );

  await rejects(
    "deleteTarif yang dipakai transaksi melempar pesan kontekstual MASIH_DIPAKAI",
    () => deleteTarif(admin, 2),
    (error) =>
      error instanceof AppError &&
      error.status === 409 &&
      error.code === "MASIH_DIPAKAI" &&
      /Tarif ini sudah dipakai transaksi/.test(error.message),
  );

  await rejects(
    "deleteArea yang dipakai transaksi melempar pesan kontekstual MASIH_DIPAKAI",
    () => deleteArea(admin, 1),
    (error) =>
      error instanceof AppError &&
      error.status === 409 &&
      error.code === "MASIH_DIPAKAI" &&
      /Area ini sudah dipakai transaksi/.test(error.message),
  );

  await rejects(
    "deleteKendaraan yang bertransaksi melempar pesan kontekstual MASIH_DIPAKAI",
    () => deleteKendaraan(admin, 1),
    (error) =>
      error instanceof AppError &&
      error.status === 409 &&
      error.code === "MASIH_DIPAKAI" &&
      /Kendaraan ini punya riwayat transaksi/.test(error.message),
  );

  summary("Regresi audit (batas bulan, tanggal log, FK MASIH_DIPAKAI)");
} finally {
  await ctx.close();
}
