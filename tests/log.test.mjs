import { buatDatabase, check, rejects, summary, ambilAktor, assert, hitung } from "./helpers.mjs";
import { listLog } from "../lib/server/services/log.ts";
import { signIn } from "../lib/server/auth.ts";
import { createArea } from "../lib/server/services/area.ts";
import { createMasuk, createKeluar } from "../lib/server/services/transaksi.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const admin = await ambilAktor(db, "admin");
const petugas = await ambilAktor(db, "petugas");

try {
  await check("login, CRUD, dan transaksi mengisi log aktivitas", async () => {
    await signIn("admin", "Admin#2026");
    await signIn("petugas", "Petugas#2026");
    await createArea(admin, { nama_area: "Area Log Uji", kapasitas: 5, terisi: 0 });
    const kendaraan = await db.query("select id_kendaraan from tb_kendaraan where plat_nomor='F 9012 DEF'");
    const masuk = await createMasuk(petugas, {
      id_area: 1,
      id_kendaraan: Number(kendaraan.rows[0].id_kendaraan),
    });
    await createKeluar(petugas, masuk.id_parkir, new Date(Date.now() + 5 * 60_000));
    assert.equal(await hitung(db, "select count(*)::int as n from tb_log_aktivitas"), 5);
  });

  await check("log terbaru memiliki waktu yang benar dan urut menurun", async () => {
    const hasil = await listLog(admin, { dari: "2026-12-01", sampai: "2026-12-31", page: 1, limit: 20 });
    assert.equal(hasil.items.length, 5);
    const times = hasil.items.map((row) => new Date(row.waktu_aktivitas).getTime());
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
    const selisih = Math.abs(Date.now() - times[0]);
    assert.ok(selisih < 10 * 60_000, `waktu log meleset ${selisih} ms`);
    assert.equal(hasil.items[0].aktivitas.includes("Transaksi keluar"), true);
  });

  await check("filter pengguna hanya menampilkan aktivitas petugas", async () => {
    const hasil = await listLog(admin, {
      dari: "2026-12-01",
      sampai: "2026-12-31",
      id_user: petugas.id,
      page: 1,
      limit: 20,
    });
    assert.equal(hasil.items.length, 3);
    assert.ok(hasil.items.every((row) => row.id_user === petugas.id));
    assert.ok(hasil.items.some((row) => /Login sebagai petugas/.test(row.aktivitas)));
  });

  await check("pencarian aksi dan pagination limit bekerja", async () => {
    const cari = await listLog(admin, {
      dari: "2026-12-01",
      sampai: "2026-12-31",
      q: "Transaksi",
      page: 1,
      limit: 20,
    });
    assert.equal(cari.items.length, 2);
    assert.ok(cari.items.every((row) => /Transaksi/.test(row.aktivitas)));

    const page1 = await listLog(admin, { dari: "2026-12-01", sampai: "2026-12-31", page: 1, limit: 2 });
    assert.equal(page1.items.length, 2);
    assert.equal(page1.pagination.total, 5);
    assert.equal(page1.pagination.totalPages, 3);
    const page3 = await listLog(admin, { dari: "2026-12-01", sampai: "2026-12-31", page: 3, limit: 2 });
    assert.equal(page3.items.length, 1);
  });

  await check("filter tanggal mengecualikan log di luar rentang", async () => {
    await db.query(
      "insert into tb_log_aktivitas (id_user, aktivitas, waktu_aktivitas) values ($1, 'Aktivitas lama', '2026-01-15 10:00:00+07')",
      [admin.id],
    );
    const januari = await listLog(admin, { dari: "2026-01-01", sampai: "2026-01-31", page: 1, limit: 10 });
    assert.equal(januari.items.length, 1);
    assert.equal(januari.items[0].aktivitas, "Aktivitas lama");
    const desember = await listLog(admin, { dari: "2026-12-01", sampai: "2026-12-31", page: 1, limit: 10 });
    assert.equal(desember.pagination.total, 5);
  });

  await check("log user yang dihapus tetap tersimpan dengan nama kosong", async () => {
    const user = await db.query(
      "insert into tb_user (nama_lengkap, username, password, role) values ('Sementara','sementara','x','petugas') returning id_user",
    );
    const id = Number(user.rows[0].id_user);
    await db.query("insert into tb_log_aktivitas (id_user, aktivitas) values ($1, 'Aktivitas sementara')", [id]);
    await db.query("delete from tb_user where id_user = $1", [id]);
    const hasil = await listLog(admin, { dari: "2026-12-01", sampai: "2026-12-31", q: "sementara", page: 1, limit: 10 });
    assert.equal(hasil.items.length, 1);
    assert.equal(hasil.items[0].id_user, null);
    assert.equal(hasil.items[0].nama_lengkap, null);
  });

  await rejects(
    "rentang tanggal terbalik pada log ditolak",
    () => listLog(admin, { dari: "2026-12-31", sampai: "2026-12-01", page: 1, limit: 10 }),
    (error) => error instanceof AppError && error.status === 400,
  );

  await rejects(
    "non-admin tidak dapat membaca log",
    () => listLog(petugas, {}),
    (error) => error instanceof AppError && error.status === 403,
  );

  summary("Log aktivitas, filter, dan limit");
} finally {
  await ctx.close();
}
