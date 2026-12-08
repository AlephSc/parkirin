import { buatDatabase, check, rejects, summary, ambilAktor, assert } from "./helpers.mjs";
import { getStruk } from "../lib/server/services/transaksi.ts";
import { getRekap } from "../lib/server/services/rekap.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const petugas = await ambilAktor(db, "petugas");
const owner = await ambilAktor(db, "owner");

try {
  const transaksiSelesai = await db.query(
    "select id_parkir from tb_transaksi where status='keluar' order by id_parkir limit 1",
  );
  const idSelesai = Number(transaksiSelesai.rows[0].id_parkir);

  await check("struk memuat data lengkap dan benar", async () => {
    const struk = await getStruk(petugas, idSelesai);
    assert.equal(struk.plat_nomor, "B 1234 XYZ");
    assert.equal(struk.jenis_kendaraan, "mobil");
    assert.equal(struk.pemilik, "Andi Pratama");
    assert.equal(struk.nama_area, "Area Mobil");
    assert.equal(struk.tarif_per_jam, 5000);
    assert.equal(struk.durasi_jam, 3);
    assert.equal(struk.biaya_total, 15000);
    assert.equal(struk.nama_petugas, "Petugas Contoh");
    assert.ok(struk.waktu_masuk);
    assert.ok(struk.waktu_keluar);
    assert.ok(struk.dicetak_pada);
    assert.equal(struk.status, "keluar");
  });

  const aktif = await db.query("select id_parkir from tb_transaksi where status='masuk' limit 1");
  await rejects(
    "struk transaksi yang masih parkir ditolak",
    () => getStruk(petugas, Number(aktif.rows[0].id_parkir)),
    (error) => error instanceof AppError && error.status === 409 && error.code === "BELUM_KELUAR",
  );

  await rejects(
    "struk transaksi tidak ada mengembalikan 404",
    () => getStruk(petugas, 999999),
    (error) => error instanceof AppError && error.status === 404,
  );

  // Satu transaksi November untuk membuktikan filter rentang.
  await db.query(
    `insert into tb_transaksi
       (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
     values (3, '2026-11-15 09:00:00+07', '2026-11-15 10:00:00+07',
             (select id_tarif from tb_tarif where jenis_kendaraan='motor'), 1, 2000, 'keluar',
             (select id_user from tb_user where username='petugas'),
             (select id_area from tb_area_parkir where nama_area='Area Motor'))`,
  );

  await check("rekap Desember 1–7 menghitung tiga transaksi seed dengan total benar", async () => {
    const rekap = await getRekap(owner, { dari: "2026-12-01", sampai: "2026-12-07", page: 1, limit: 10 });
    assert.equal(rekap.ringkasan.jumlah_transaksi, 3);
    assert.equal(rekap.ringkasan.total_pendapatan, 21000);
    assert.equal(rekap.ringkasan.rata_rata, 7000);
    assert.equal(rekap.ringkasan.kendaraan_unik, 3);
    assert.equal(rekap.transaksi.length, 3);
    assert.equal(rekap.group, "hari");
    assert.deepEqual(rekap.kelompok, [
      { periode: "2026-12-01", jumlah: 1, pendapatan: 15000 },
      { periode: "2026-12-02", jumlah: 1, pendapatan: 2000 },
      { periode: "2026-12-05", jumlah: 1, pendapatan: 4000 },
    ]);
  });

  await check("transaksi di luar rentang tidak ikut dihitung", async () => {
    const november = await getRekap(owner, { dari: "2026-11-01", sampai: "2026-11-30", page: 1, limit: 10 });
    assert.equal(november.ringkasan.jumlah_transaksi, 1);
    assert.equal(november.ringkasan.total_pendapatan, 2000);
    const oktober = await getRekap(owner, { dari: "2026-10-01", sampai: "2026-10-31", page: 1, limit: 10 });
    assert.equal(oktober.ringkasan.jumlah_transaksi, 0);
    assert.equal(oktober.ringkasan.total_pendapatan, 0);
    assert.deepEqual(oktober.kelompok, []);
  });

  await check("rentang kustom dan pengelompokan bulanan bekerja", async () => {
    const custom = await getRekap(owner, { dari: "2026-12-02", sampai: "2026-12-05", page: 1, limit: 10 });
    assert.equal(custom.ringkasan.jumlah_transaksi, 2);
    assert.equal(custom.ringkasan.total_pendapatan, 6000);

    const bulanan = await getRekap(owner, { dari: "2026-12-01", sampai: "2026-12-31", group: "bulan", page: 1, limit: 10 });
    assert.equal(bulanan.group, "bulan");
    assert.deepEqual(bulanan.kelompok, [{ periode: "2026-12", jumlah: 3, pendapatan: 21000 }]);

    const otomatis = await getRekap(owner, { dari: "2026-01-01", sampai: "2026-12-31", page: 1, limit: 10 });
    assert.equal(otomatis.group, "bulan");
  });

  await check("rekap terpaginasi dan detail transaksi memakai limit", async () => {
    const page1 = await getRekap(owner, { dari: "2026-12-01", sampai: "2026-12-07", page: 1, limit: 2 });
    assert.equal(page1.transaksi.length, 2);
    assert.equal(page1.pagination.total, 3);
    assert.equal(page1.pagination.totalPages, 2);
    const page2 = await getRekap(owner, { dari: "2026-12-01", sampai: "2026-12-07", page: 2, limit: 2 });
    assert.equal(page2.transaksi.length, 1);
    assert.ok(new Date(page1.transaksi[0].waktu_keluar).getTime() >= new Date(page1.transaksi[1].waktu_keluar).getTime());
  });

  await rejects(
    "rentang tanggal terbalik ditolak",
    () => getRekap(owner, { dari: "2026-12-07", sampai: "2026-12-01", page: 1, limit: 10 }),
    (error) => error instanceof AppError && error.status === 400 && error.code === "RENTANG_TIDAK_VALID",
  );

  await rejects(
    "tanggal tidak valid ditolak",
    () => getRekap(owner, { dari: "2026-02-30", sampai: "2026-03-01", page: 1, limit: 10 }),
    (error) => error instanceof AppError && error.status === 400,
  );

  summary("Struk parkir & rekap rentang waktu owner");
} finally {
  await ctx.close();
}
