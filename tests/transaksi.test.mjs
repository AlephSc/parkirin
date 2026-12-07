import { buatDatabase, check, rejects, summary, ambilAktor, assert, hitung } from "./helpers.mjs";
import {
  createMasuk,
  createKeluar,
  hitungBiaya,
  listTransaksiPetugas,
} from "../lib/server/services/transaksi.ts";
import { createArea } from "../lib/server/services/area.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const petugas = await ambilAktor(db, "petugas");
const admin = await ambilAktor(db, "admin");

const kendaraanId = async (plat) => {
  const r = await db.query("select id_kendaraan from tb_kendaraan where plat_nomor = $1", [plat]);
  return r.rows[0] ? Number(r.rows[0].id_kendaraan) : null;
};
const areaId = async (nama) => {
  const r = await db.query("select id_area, terisi, kapasitas from tb_area_parkir where nama_area = $1", [nama]);
  return r.rows[0];
};
const trx = async (id) => {
  const r = await db.query(
    "select status, durasi_jam, biaya_total, waktu_masuk, waktu_keluar, id_area from tb_transaksi where id_parkir = $1",
    [id],
  );
  return r.rows[0];
};

try {
  await check("rumus biaya: ceiling per jam dengan minimum 1 jam", () => {
    const masuk = new Date("2026-12-07T08:00:00+07:00");
    assert.deepEqual(hitungBiaya(masuk, new Date("2026-12-07T08:00:00+07:00"), 2000), { durasi_jam: 1, biaya_total: 2000 });
    assert.deepEqual(hitungBiaya(masuk, new Date("2026-12-07T09:00:00+07:00"), 2000), { durasi_jam: 1, biaya_total: 2000 });
    assert.deepEqual(hitungBiaya(masuk, new Date("2026-12-07T09:01:00+07:00"), 2000), { durasi_jam: 2, biaya_total: 4000 });
    assert.deepEqual(hitungBiaya(masuk, new Date("2026-12-07T10:30:00+07:00"), 5000), { durasi_jam: 3, biaya_total: 15000 });
    assert.throws(() => hitungBiaya(masuk, new Date("2026-12-07T07:59:00+07:00"), 5000), /sebelum waktu masuk/);
  });

  await check("seed konsisten: dua transaksi aktif dan area terisi cocok", async () => {
    assert.equal(await hitung(db, "select count(*)::int as n from tb_transaksi where status='masuk'"), 2);
    const area = await db.query("select coalesce(sum(terisi),0)::int as n from tb_area_parkir");
    assert.equal(Number(area.rows[0].n), 2);
  });

  const areaUji = await areaId("Area Campuran");
  const f9012 = await kendaraanId("F 9012 DEF");

  await check("transaksi masuk kendaraan terdaftar menambah terisi dan mencatat waktu", async () => {
    const hasil = await createMasuk(petugas, { id_area: areaUji.id_area, id_kendaraan: f9012 });
    assert.ok(hasil.id_parkir > 0);
    assert.equal(hasil.plat_nomor, "F 9012 DEF");
    const row = await trx(hasil.id_parkir);
    assert.equal(row.status, "masuk");
    assert.ok(row.waktu_masuk);
    assert.equal(row.waktu_keluar, null);
    const area = await areaId("Area Campuran");
    assert.equal(Number(area.terisi), 1);
    const log = await db.query(
      "select aktivitas from tb_log_aktivitas order by id_log desc limit 1",
    );
    assert.match(log.rows[0].aktivitas, /Transaksi masuk F 9012 DEF/);
  });

  await check("transaksi masuk kendaraan baru membuat data kendaraan dalam transaksi yang sama", async () => {
    const hasil = await createMasuk(petugas, {
      id_area: areaUji.id_area,
      plat_nomor: "b 555 txt",
      jenis_kendaraan: "mobil",
      warna: "Silver",
      pemilik: "Dewi",
    });
    assert.equal(hasil.plat_nomor, "B 555 TXT");
    const k = await db.query("select jenis_kendaraan, id_user from tb_kendaraan where plat_nomor='B 555 TXT'");
    assert.equal(k.rows[0].jenis_kendaraan, "mobil");
    assert.equal(Number(k.rows[0].id_user), petugas.id);
    const row = await trx(hasil.id_parkir);
    assert.equal(row.status, "masuk");
    assert.equal(Number((await areaId("Area Campuran")).terisi), 2);
  });

  const areaKecil = await createArea(admin, { nama_area: "Area Penuh Uji", kapasitas: 1, terisi: 0 });
  await createMasuk(petugas, {
    id_area: areaKecil.id_area,
    plat_nomor: "B 666 TXT",
    jenis_kendaraan: "mobil",
  });

  await rejects(
    "area penuh menolak transaksi masuk tanpa menambah kendaraan",
    () => createMasuk(petugas, {
      id_area: areaKecil.id_area,
      plat_nomor: "B 777 TXT",
      jenis_kendaraan: "mobil",
    }),
    (error) => error instanceof AppError && error.status === 409 && error.code === "AREA_PENUH",
  );
  await check("area tetap penuh dan kendaraan gagal tidak tersimpan", async () => {
    assert.equal(Number((await areaId("Area Penuh Uji")).terisi), 1);
    assert.equal(await kendaraanId("B 777 TXT"), null);
  });

  await rejects(
    "kendaraan yang masih parkir tidak bisa masuk lagi",
    () => createMasuk(petugas, { id_area: 1, id_kendaraan: f9012 }),
    (error) => error instanceof AppError && error.status === 409 && error.code === "SUDAH_PARKIR",
  );

  const masukF = await db.query("select id_parkir, waktu_masuk from tb_transaksi where id_kendaraan=$1 and status='masuk'", [f9012]);
  const fId = Number(masukF.rows[0].id_parkir);
  const fMasuk = new Date(masukF.rows[0].waktu_masuk);

  await check("transaksi keluar menghitung durasi ceiling dan biaya, lalu mengurangi terisi", async () => {
    const keluar = new Date(fMasuk.getTime() + 61 * 60_000);
    const hasil = await createKeluar(petugas, fId, keluar);
    assert.equal(hasil.durasi_jam, 2);
    assert.equal(hasil.tarif_per_jam, 2000);
    assert.equal(hasil.biaya_total, 4000);
    const row = await trx(fId);
    assert.equal(row.status, "keluar");
    assert.equal(Number(row.durasi_jam), 2);
    assert.equal(Number(row.biaya_total), 4000);
    assert.ok(row.waktu_keluar);
    assert.equal(Number((await areaId("Area Campuran")).terisi), 1);
  });

  await rejects(
    "transaksi yang sudah keluar tidak bisa keluar dua kali",
    () => createKeluar(petugas, fId),
    (error) => error instanceof AppError && error.status === 409 && error.code === "SUDAH_KELUAR",
  );
  await check("dobel keluar tidak mengubah terisi", async () => {
    assert.equal(Number((await areaId("Area Campuran")).terisi), 1);
  });

  const mobilBaru = await db.query(
    "select id_parkir, waktu_masuk from tb_transaksi where status='masuk' and id_kendaraan=(select id_kendaraan from tb_kendaraan where plat_nomor='B 555 TXT')",
  );
  const mobilId = Number(mobilBaru.rows[0].id_parkir);
  const mobilMasuk = new Date(mobilBaru.rows[0].waktu_masuk);

  await rejects(
    "waktu keluar sebelum waktu masuk ditolak dan transaksi tetap aktif",
    () => createKeluar(petugas, mobilId, new Date(mobilMasuk.getTime() - 60_000)),
    (error) => error instanceof AppError && error.status === 400,
  );
  await check("transaksi tetap masuk setelah percobaan waktu tidak valid", async () => {
    assert.equal((await trx(mobilId)).status, "masuk");
    assert.equal(Number((await areaId("Area Campuran")).terisi), 1);
  });

  await check("keluar mobil dihitung 3 jam (2 jam 1 menit)", async () => {
    const hasil = await createKeluar(petugas, mobilId, new Date(mobilMasuk.getTime() + 121 * 60_000));
    assert.equal(hasil.durasi_jam, 3);
    assert.equal(hasil.biaya_total, 15000);
    assert.equal(Number((await areaId("Area Campuran")).terisi), 0);
  });

  const aktifMobil = await db.query(
    "select id_parkir from tb_transaksi where status='masuk' and id_kendaraan=(select id_kendaraan from tb_kendaraan where plat_nomor='B 1234 XYZ')",
  );
  const bId = Number(aktifMobil.rows[0].id_parkir);
  await check("dua permintaan keluar bersamaan hanya menghasilkan satu transaksi keluar", async () => {
    const results = await Promise.allSettled([
      createKeluar(petugas, bId, new Date("2026-12-07T11:00:00+07:00")),
      createKeluar(petugas, bId, new Date("2026-12-07T11:00:00+07:00")),
    ]);
    const sukses = results.filter((r) => r.status === "fulfilled");
    const gagal = results.filter((r) => r.status === "rejected");
    assert.equal(sukses.length, 1);
    assert.equal(gagal.length, 1);
    assert.equal(gagal[0].reason.status, 409);
    assert.equal((await trx(bId)).status, "keluar");
    assert.equal(Number((await areaId("Area Mobil")).terisi), 0);
  });

  const dId = Number((await db.query(
    "select id_parkir from tb_transaksi where status='masuk' and id_kendaraan=(select id_kendaraan from tb_kendaraan where plat_nomor='D 5678 ABC')",
  )).rows[0].id_parkir);
  await check("kendaraan bisa masuk kembali setelah keluar", async () => {
    await createKeluar(petugas, dId, new Date("2026-12-07T10:01:00+07:00"));
    assert.equal(Number((await areaId("Area Motor")).terisi), 0);
    const masukLagi = await createMasuk(petugas, { id_area: 1, id_kendaraan: await kendaraanId("D 5678 ABC") });
    assert.ok(masukLagi.id_parkir > 0);
    assert.equal(Number((await areaId("Area Motor")).terisi), 1);
  });

  await check("daftar transaksi petugas memuat transaksi aktif dan selesai", async () => {
    const daftar = await listTransaksiPetugas(petugas, { page: 1, limit: 50 });
    assert.ok(daftar.items.length >= 7);
    assert.ok(daftar.items.some((row) => row.status === "masuk"));
    assert.ok(daftar.items.some((row) => row.status === "keluar"));
    assert.ok(daftar.aktif >= 1);
  });

  await rejects(
    "aktor tanpa peran petugas tidak dapat membuat transaksi",
    () => createMasuk(admin, { id_area: 1, id_kendaraan: 1 }),
    (error) => error instanceof AppError && error.status === 403,
  );

  summary("Transaksi masuk/keluar, kapasitas, dan anti dobel-keluar");
} finally {
  await ctx.close();
}
