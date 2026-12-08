import { buatDatabase, check, rejects, summary, ambilAktor, assert, hitung } from "./helpers.mjs";
import { createUser, deleteUser, listUsers, updateUser } from "../lib/server/services/users.ts";
import { createTarif, deleteTarif, listTarif, updateTarif } from "../lib/server/services/tarif.ts";
import { createArea, deleteArea, listArea, updateArea } from "../lib/server/services/area.ts";
import { createKendaraan, deleteKendaraan, listKendaraan, updateKendaraan } from "../lib/server/services/kendaraan.ts";
import { signIn } from "../lib/server/auth.ts";
import { AppError } from "../lib/server/errors.ts";

const ctx = await buatDatabase();
const { db } = ctx;
console.log(`Database uji: ${ctx.mode}`);

const admin = await ambilAktor(db, "admin");

try {
  const user = await createUser(admin, {
    nama_lengkap: "Kasir Baru",
    username: "kasir.baru",
    password: "Rahasia#1",
    role: "petugas",
  });
  await check("admin menambah user dan kata sandi tersimpan sebagai hash", async () => {
    assert.equal(user.username, "kasir.baru");
    const row = await db.query("select password from tb_user where id_user = $1", [user.id]);
    assert.match(row.rows[0].password, /^scrypt\$/);
    assert.ok(!row.rows[0].password.includes("Rahasia#1"));
    assert.equal((await signIn("kasir.baru", "Rahasia#1")).user.role, "petugas");
  });

  await rejects(
    "username duplikat ditolak dengan pesan jelas",
    () => createUser(admin, { nama_lengkap: "Lain", username: "kasir.baru", password: "Rahasia#2", role: "petugas" }),
    (error) => error instanceof AppError && error.status === 409 && /Username sudah digunakan/.test(error.message),
  );

  await rejects(
    "role di luar daftar ditolak validasi",
    () => createUser(admin, { nama_lengkap: "Lain", username: "lain", password: "Rahasia#2", role: "manajer" }),
    (error) => error instanceof AppError && error.status === 400,
  );

  await check("admin mengubah nama, peran, status, dan kata sandi user", async () => {
    const updated = await updateUser(admin, user.id, {
      nama_lengkap: "Kasir Diperbarui",
      role: "owner",
      status_aktif: false,
      password: "Baru#2026",
    });
    assert.equal(updated.nama_lengkap, "Kasir Diperbarui");
    assert.equal(updated.role, "owner");
    assert.equal(updated.status_aktif, false);
    await assert.rejects(() => signIn("kasir.baru", "Baru#2026"), /salah/);
    await updateUser(admin, user.id, { status_aktif: true });
    assert.equal((await signIn("kasir.baru", "Baru#2026")).user.role, "owner");
    assert.equal((await listUsers(admin)).length, 4);
  });

  await rejects(
    "admin tidak bisa menonaktifkan akun sendiri",
    () => updateUser(admin, admin.id, { status_aktif: false }),
    (error) => error instanceof AppError && error.status === 400 && error.code === "AKUN_SENDIRI",
  );

  await rejects(
    "admin tidak bisa menghapus akun sendiri",
    () => deleteUser(admin, admin.id),
    (error) => error instanceof AppError && error.status === 400,
  );

  await check("admin menghapus user tanpa riwayat transaksi", async () => {
    await deleteUser(admin, user.id);
    assert.equal((await listUsers(admin)).length, 3);
  });

  const petugas = await ambilAktor(db, "petugas");
  await rejects(
    "user dengan riwayat transaksi tidak bisa dihapus (restrict)",
    () => deleteUser(admin, petugas.id),
    (error) => error instanceof AppError && error.status === 409 && error.code === "MASIH_DIPAKAI",
  );

  const tarifLainnya = (await listTarif(admin)).find((row) => row.jenis_kendaraan === "lainnya");
  await deleteTarif(admin, tarifLainnya.id_tarif);
  const tarif = await createTarif(admin, { jenis_kendaraan: "lainnya", tarif_per_jam: 7500 });
  await check("admin menambah dan mengubah tarif", async () => {
    const changed = await updateTarif(admin, tarif.id_tarif, { jenis_kendaraan: "lainnya", tarif_per_jam: 8000 });
    assert.equal(changed.tarif_per_jam, 8000);
    const all = await listTarif(admin);
    assert.equal(all.length, 3);
  });

  await rejects(
    "tarif jenis kendaraan ganda ditolak",
    () => createTarif(admin, { jenis_kendaraan: "mobil", tarif_per_jam: 1000 }),
    (error) => error instanceof AppError && error.status === 409,
  );

  await check("admin menghapus tarif yang belum dipakai", async () => {
    await deleteTarif(admin, tarif.id_tarif);
    assert.equal((await listTarif(admin)).length, 2);
  });

  await rejects(
    "tarif yang dipakai transaksi tidak bisa dihapus",
    () => deleteTarif(admin, 2),
    (error) => error instanceof AppError && error.status === 409,
  );

  const area = await createArea(admin, { nama_area: "Area Uji", kapasitas: 5, terisi: 0 });
  await check("admin menambah dan mengubah area dengan validasi kapasitas", async () => {
    const changed = await updateArea(admin, area.id_area, { nama_area: "Area Uji", kapasitas: 6, terisi: 4 });
    assert.equal(changed.kapasitas, 6);
    assert.equal(changed.terisi, 4);
    assert.equal((await listArea(admin)).length, 4);
  });

  await rejects(
    "area dengan terisi melebihi kapasitas ditolak",
    () => updateArea(admin, area.id_area, { nama_area: "Area Uji", kapasitas: 3, terisi: 4 }),
    (error) => error instanceof AppError && error.status === 400 && /melebihi kapasitas/.test(error.message),
  );

  await rejects(
    "nama area duplikat ditolak",
    () => createArea(admin, { nama_area: "Area Uji", kapasitas: 2, terisi: 0 }),
    (error) => error instanceof AppError && error.status === 409,
  );

  await check("admin menghapus area yang belum dipakai", async () => {
    await deleteArea(admin, area.id_area);
    assert.equal((await listArea(admin)).length, 3);
  });

  await rejects(
    "area yang dipakai transaksi tidak bisa dihapus",
    () => deleteArea(admin, 1),
    (error) => error instanceof AppError && error.status === 409,
  );

  const kendaraan = await createKendaraan(admin, {
    plat_nomor: "b 777 uji",
    jenis_kendaraan: "mobil",
    warna: "Biru",
    pemilik: "Rina",
  });
  await check("admin menambah kendaraan, plat dinormalisasi, lalu mengubahnya", async () => {
    assert.equal(kendaraan.plat_nomor, "B 777 UJI");
    assert.equal(kendaraan.jenis_kendaraan, "mobil");
    const changed = await updateKendaraan(admin, kendaraan.id_kendaraan, {
      plat_nomor: "B 777 UJI",
      jenis_kendaraan: "mobil",
      warna: "Hijau",
      pemilik: "Rina",
    });
    assert.equal(changed.warna, "Hijau");
    assert.equal((await listKendaraan(admin)).length, 4);
  });

  await rejects(
    "plat nomor duplikat ditolak",
    () => createKendaraan(admin, { plat_nomor: "B 1234 XYZ", jenis_kendaraan: "mobil" }),
    (error) => error instanceof AppError && error.status === 409 && /Plat nomor sudah terdaftar/.test(error.message),
  );

  await rejects(
    "jenis kendaraan tidak dikenal ditolak",
    () => createKendaraan(admin, { plat_nomor: "B 888 X", jenis_kendaraan: "pesawat" }),
    (error) => error instanceof AppError && error.status === 400,
  );

  await check("admin menghapus kendaraan yang belum dipakai", async () => {
    await deleteKendaraan(admin, kendaraan.id_kendaraan);
    assert.equal((await listKendaraan(admin)).length, 3);
  });

  await rejects(
    "kendaraan yang punya riwayat transaksi tidak bisa dihapus",
    () => deleteKendaraan(admin, 1),
    (error) => error instanceof AppError && error.status === 409,
  );

  await check("semua aksi CRUD tercatat di log aktivitas", async () => {
    const total = await hitung(db, "select count(*)::int as n from tb_log_aktivitas");
    assert.ok(total >= 12, `log hanya ${total}`);
    const actions = await db.query("select aktivitas from tb_log_aktivitas");
    const text = actions.rows.map((row) => row.aktivitas).join(" | ");
    assert.match(text, /Tambah user kasir\.baru/);
    assert.match(text, /Hapus kendaraan B 777 UJI/);
  });

  summary("CRUD admin & validasi relasi");
} finally {
  await ctx.close();
}
