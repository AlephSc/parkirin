-- P2 Parkirin — DATA CONTOH (bukan data nyata).
-- Idempoten: aman dijalankan berulang; data yang sudah ada tidak ditimpa.
-- Akun contoh memakai kata sandi demo. WAJIB diganti sebelum produksi.
--   admin   / Admin#2026
--   petugas / Petugas#2026
--   owner   / Owner#2026
-- Hash dibuat dengan scrypt (salt acak, 32-byte digest) sesuai lib/server/auth.ts.

insert into tb_user (nama_lengkap, username, password, role, status_aktif)
values
  ('Administrator Contoh', 'admin',
   'scrypt$b21c81400e7cad54$af1108f8568661fbd25624865230e32325cb3d2d6e0afdf03c4e0a0dc6b3457a',
   'admin', true),
  ('Petugas Contoh', 'petugas',
   'scrypt$255803cb8b8e160d$0ae95801e07004c6eaf76cd3acbff6a93976a8d0b152c5c3b26edf73e708f210',
   'petugas', true),
  ('Owner Contoh', 'owner',
   'scrypt$cf5df5c0878e5e4f$c12fa1f03b1a07872cc5f43208321b653353b33308d8948ce43c0cad02c406fc',
   'owner', true)
on conflict (username) do nothing;

-- Tarif contoh (angka fiktif, hanya untuk demonstrasi).
insert into tb_tarif (jenis_kendaraan, tarif_per_jam)
values ('motor', 2000), ('mobil', 5000), ('lainnya', 10000)
on conflict (jenis_kendaraan) do nothing;

-- Area contoh. `terisi` disamakan dengan dua transaksi aktif di bawah.
insert into tb_area_parkir (nama_area, kapasitas, terisi)
values
  ('Area Motor', 50, 1),
  ('Area Mobil', 30, 1),
  ('Area Campuran', 20, 0)
on conflict (nama_area) do nothing;

insert into tb_kendaraan (plat_nomor, jenis_kendaraan, warna, pemilik, id_user)
values
  ('B 1234 XYZ', 'mobil', 'Hitam', 'Andi Pratama',
   (select id_user from tb_user where username = 'petugas')),
  ('D 5678 ABC', 'motor', 'Merah', 'Siti Rahma',
   (select id_user from tb_user where username = 'petugas')),
  ('F 9012 DEF', 'motor', 'Putih', 'Budi Santoso',
   (select id_user from tb_user where username = 'petugas'))
on conflict (plat_nomor) do nothing;

-- Transaksi selesai (contoh rekap owner).
insert into tb_transaksi
  (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
select k.id_kendaraan,
       '2026-12-01 08:10:00+07'::timestamptz,
       '2026-12-01 10:35:00+07'::timestamptz,
       (select id_tarif from tb_tarif where jenis_kendaraan = 'mobil'),
       3, 15000, 'keluar',
       (select id_user from tb_user where username = 'petugas'),
       (select id_area from tb_area_parkir where nama_area = 'Area Mobil')
from tb_kendaraan k
where k.plat_nomor = 'B 1234 XYZ'
  and not exists (
    select 1 from tb_transaksi t
    where t.id_kendaraan = k.id_kendaraan
      and t.waktu_masuk = '2026-12-01 08:10:00+07'::timestamptz
  );

insert into tb_transaksi
  (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
select k.id_kendaraan,
       '2026-12-02 09:00:00+07'::timestamptz,
       '2026-12-02 09:45:00+07'::timestamptz,
       (select id_tarif from tb_tarif where jenis_kendaraan = 'motor'),
       1, 2000, 'keluar',
       (select id_user from tb_user where username = 'petugas'),
       (select id_area from tb_area_parkir where nama_area = 'Area Motor')
from tb_kendaraan k
where k.plat_nomor = 'D 5678 ABC'
  and not exists (
    select 1 from tb_transaksi t
    where t.id_kendaraan = k.id_kendaraan
      and t.waktu_masuk = '2026-12-02 09:00:00+07'::timestamptz
  );

insert into tb_transaksi
  (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
select k.id_kendaraan,
       '2026-12-05 16:20:00+07'::timestamptz,
       '2026-12-05 18:05:00+07'::timestamptz,
       (select id_tarif from tb_tarif where jenis_kendaraan = 'motor'),
       2, 4000, 'keluar',
       (select id_user from tb_user where username = 'petugas'),
       (select id_area from tb_area_parkir where nama_area = 'Area Motor')
from tb_kendaraan k
where k.plat_nomor = 'F 9012 DEF'
  and not exists (
    select 1 from tb_transaksi t
    where t.id_kendaraan = k.id_kendaraan
      and t.waktu_masuk = '2026-12-05 16:20:00+07'::timestamptz
  );

-- Dua transaksi aktif (kendaraan sedang di dalam area).
insert into tb_transaksi
  (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
select k.id_kendaraan,
       '2026-12-07 08:00:00+07'::timestamptz,
       null,
       (select id_tarif from tb_tarif where jenis_kendaraan = 'motor'),
       null, null, 'masuk',
       (select id_user from tb_user where username = 'petugas'),
       (select id_area from tb_area_parkir where nama_area = 'Area Motor')
from tb_kendaraan k
where k.plat_nomor = 'D 5678 ABC'
  and not exists (
    select 1 from tb_transaksi t
    where t.id_kendaraan = k.id_kendaraan
      and t.waktu_masuk = '2026-12-07 08:00:00+07'::timestamptz
  );

insert into tb_transaksi
  (id_kendaraan, waktu_masuk, waktu_keluar, id_tarif, durasi_jam, biaya_total, status, id_user, id_area)
select k.id_kendaraan,
       '2026-12-07 09:15:00+07'::timestamptz,
       null,
       (select id_tarif from tb_tarif where jenis_kendaraan = 'mobil'),
       null, null, 'masuk',
       (select id_user from tb_user where username = 'petugas'),
       (select id_area from tb_area_parkir where nama_area = 'Area Mobil')
from tb_kendaraan k
where k.plat_nomor = 'B 1234 XYZ'
  and not exists (
    select 1 from tb_transaksi t
    where t.id_kendaraan = k.id_kendaraan
      and t.waktu_masuk = '2026-12-07 09:15:00+07'::timestamptz
  );
