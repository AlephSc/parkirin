-- P2 Parkirin — skema PostgreSQL
-- Selaras "Skema Database Aplikasi Parkir" (SPK P2-25/26).
-- Idempoten: aman dijalankan berulang dengan psql -f db/schema.sql.
-- Tipe datetime PDF dipetakan ke timestamptz (rekomendasi spec 4.1) agar
-- perhitungan durasi dan filter tanggal Jakarta tidak bergeser zona waktu.

create table if not exists tb_user (
  id_user       serial primary key,                 -- int(11)
  nama_lengkap  varchar(50)  not null,              -- varchar(50)
  username      varchar(50)  not null unique,       -- varchar(50)
  password      varchar(100) not null,              -- varchar(100), berisi hash scrypt
  role          text not null check (role in ('admin', 'petugas', 'owner')),
  status_aktif  boolean not null default true,      -- tinyint(1)
  session_version integer not null default 0        -- dinaikkan untuk mencabut semua sesi
);
-- Migrasi idempoten untuk database lama yang belum punya kolom versi sesi.
alter table tb_user add column if not exists session_version integer not null default 0;

create table if not exists tb_tarif (
  id_tarif         serial primary key,              -- int(11)
  jenis_kendaraan  text not null unique
                   check (jenis_kendaraan in ('motor', 'mobil', 'lainnya')),
  tarif_per_jam    numeric(10, 0) not null check (tarif_per_jam >= 0) -- decimal(10,0)
);

create table if not exists tb_area_parkir (
  id_area    serial primary key,                    -- int(11)
  nama_area  varchar(50) not null unique,           -- varchar(50)
  kapasitas  integer not null check (kapasitas > 0),-- int(5)
  terisi     integer not null default 0 check (terisi >= 0) -- int(5)
);

create table if not exists tb_kendaraan (
  id_kendaraan     serial primary key,              -- int(11)
  plat_nomor       varchar(15) not null unique,      -- varchar(15)
  jenis_kendaraan  varchar(20) not null,             -- varchar(20)
  warna            varchar(20),                      -- varchar(20)
  pemilik          varchar(100),                     -- varchar(100)
  id_user          integer references tb_user(id_user) on delete set null -- penginput [Asumsi]
);

create table if not exists tb_transaksi (
  id_parkir     serial primary key,                  -- int(11)
  id_kendaraan  integer not null references tb_kendaraan(id_kendaraan) on delete restrict,
  waktu_masuk   timestamptz not null,                -- datetime
  waktu_keluar  timestamptz,                         -- NULL saat masih masuk
  id_tarif      integer not null references tb_tarif(id_tarif) on delete restrict,
  durasi_jam    integer check (durasi_jam >= 0),     -- int(5)
  biaya_total   numeric(10, 0) check (biaya_total >= 0), -- decimal(10,0)
  status        text not null default 'masuk'
                check (status in ('masuk', 'keluar')),
  id_user       integer not null references tb_user(id_user) on delete restrict, -- petugas pencatat
  id_area       integer not null references tb_area_parkir(id_area) on delete restrict,
  constraint trx_keluar_lengkap check (
    (status = 'masuk' and waktu_keluar is null)
    or (status = 'keluar' and waktu_keluar is not null
        and durasi_jam is not null and biaya_total is not null)
  )
);

create table if not exists tb_log_aktivitas (
  id_log            serial primary key,              -- int(11)
  id_user           integer references tb_user(id_user) on delete set null, -- int(11)
  aktivitas         varchar(100) not null,           -- varchar(100)
  waktu_aktivitas   timestamptz not null default now() -- datetime
);

-- Index untuk query daftar, rekap rentang waktu, dan log (spec langkah 7: limit + index).
create index if not exists idx_trx_status       on tb_transaksi(status);
create index if not exists idx_trx_waktu_masuk  on tb_transaksi(waktu_masuk desc);
create index if not exists idx_trx_waktu_keluar on tb_transaksi(waktu_keluar desc) where status = 'keluar';
create index if not exists idx_trx_kendaraan    on tb_transaksi(id_kendaraan);
create index if not exists idx_trx_area         on tb_transaksi(id_area);
create index if not exists idx_log_waktu        on tb_log_aktivitas(waktu_aktivitas desc);
create index if not exists idx_log_user         on tb_log_aktivitas(id_user);
create index if not exists idx_kendaraan_plat   on tb_kendaraan(plat_nomor);

-- Satu kendaraan hanya boleh punya satu transaksi aktif; mencegah dobel masuk.
create unique index if not exists uq_trx_aktif_kendaraan
  on tb_transaksi(id_kendaraan) where status = 'masuk';
