# ERD — Parkirin

Dokumen ini memetakan **6 tabel** dari “Skema Database Aplikasi Parkir” (SPK P2-25/26) ke PostgreSQL, beserta relasi, constraint, index, dan keputusan desain.

## 1. Diagram ERD

```mermaid
erDiagram
    tb_user ||--o{ tb_kendaraan : "menginput (opsional)"
    tb_user ||--o{ tb_transaksi : "mencatat transaksi"
    tb_user ||--o{ tb_log_aktivitas : "menghasilkan log"
    tb_kendaraan ||--o{ tb_transaksi : "diparkir"
    tb_tarif ||--o{ tb_transaksi : "dikenakan tarif"
    tb_area_parkir ||--o{ tb_transaksi : "menampung"

    tb_user {
        serial id_user PK
        varchar nama_lengkap
        varchar username UK
        varchar password
        text role
        boolean status_aktif
    }

    tb_tarif {
        serial id_tarif PK
        text jenis_kendaraan UK
        numeric tarif_per_jam
    }

    tb_area_parkir {
        serial id_area PK
        varchar nama_area UK
        integer kapasitas
        integer terisi
    }

    tb_kendaraan {
        serial id_kendaraan PK
        varchar plat_nomor UK
        varchar jenis_kendaraan
        varchar warna
        varchar pemilik
        integer id_user FK
    }

    tb_transaksi {
        serial id_parkir PK
        integer id_kendaraan FK
        timestamptz waktu_masuk
        timestamptz waktu_keluar
        integer id_tarif FK
        integer durasi_jam
        numeric biaya_total
        text status
        integer id_user FK
        integer id_area FK
    }

    tb_log_aktivitas {
        serial id_log PK
        integer id_user FK
        varchar aktivitas
        timestamptz waktu_aktivitas
    }
```

## 2. Kamus data

### 2.1 `tb_user`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_user` | `serial` | tidak | PK | ID user |
| `nama_lengkap` | `varchar(50)` | tidak | — | Nama tampilan |
| `username` | `varchar(50)` | tidak | `unique` | Login, disimpan lowercase oleh aplikasi |
| `password` | `varchar(100)` | tidak | — | Hash scrypt `scrypt$salt$hex` |
| `role` | `text` | tidak | `check in ('admin','petugas','owner')` | Peran |
| `status_aktif` | `boolean` | tidak | `default true` | Akun nonaktif tidak boleh login |

### 2.2 `tb_tarif`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_tarif` | `serial` | tidak | PK | ID tarif |
| `jenis_kendaraan` | `text` | tidak | `unique`, `check in ('motor','mobil','lainnya')` | Satu tarif per jenis |
| `tarif_per_jam` | `numeric(10,0)` | tidak | `check >= 0` | Rupiah tanpa desimal |

### 2.3 `tb_area_parkir`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_area` | `serial` | tidak | PK | ID area |
| `nama_area` | `varchar(50)` | tidak | `unique` | Nama area |
| `kapasitas` | `integer` | tidak | `check > 0` | Daya tampung |
| `terisi` | `integer` | tidak | `default 0`, `check >= 0` | Diubah dalam transaksi DB |

`terisi <= kapasitas` bersifat **lintas tabel operasional**: divalidasi di service `createMasuk` di dalam transaksi dengan `SELECT … FOR UPDATE` dan update bersyarat, lalu dijaga konsisten oleh `createKeluar`.

### 2.4 `tb_kendaraan`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_kendaraan` | `serial` | tidak | PK | ID kendaraan |
| `plat_nomor` | `varchar(15)` | tidak | `unique` | Dinormalisasi uppercase + spasi tunggal |
| `jenis_kendaraan` | `varchar(20)` | tidak | — | Nilai mengikuti tarif |
| `warna` | `varchar(20)` | ya | — | Opsional |
| `pemilik` | `varchar(100)` | ya | — | Opsional |
| `id_user` | `integer` | ya | FK `tb_user(id_user) on delete set null` | Petugas/admin penginput [asumsi] |

### 2.5 `tb_transaksi`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_parkir` | `serial` | tidak | PK | ID transaksi / struk |
| `id_kendaraan` | `integer` | tidak | FK `tb_kendaraan` `restrict` | Kendaraan |
| `waktu_masuk` | `timestamptz` | tidak | — | Waktu masuk |
| `waktu_keluar` | `timestamptz` | ya | — | NULL saat aktif |
| `id_tarif` | `integer` | tidak | FK `tb_tarif` `restrict` | Snapshot tarif |
| `durasi_jam` | `integer` | ya | `check >= 0` | Diisi saat keluar |
| `biaya_total` | `numeric(10,0)` | ya | `check >= 0` | Diisi saat keluar |
| `status` | `text` | tidak | `default 'masuk'`, `check in ('masuk','keluar')` | Status |
| `id_user` | `integer` | tidak | FK `tb_user` `restrict` | Petugas pencatat |
| `id_area` | `integer` | tidak | FK `tb_area_parkir` `restrict` | Area saat masuk |

Constraint `trx_keluar_lengkap`:

```sql
(status = 'masuk' and waktu_keluar is null)
or
(status = 'keluar' and waktu_keluar is not null
 and durasi_jam is not null and biaya_total is not null)
```

### 2.6 `tb_log_aktivitas`

| Kolom | Tipe | Null | Default / constraint | Keterangan |
|---|---|---|---|---|
| `id_log` | `serial` | tidak | PK | ID log |
| `id_user` | `integer` | ya | FK `tb_user` `on delete set null` | Pelaku; NULL jika user dihapus |
| `aktivitas` | `varchar(100)` | tidak | — | Deskripsi aksi |
| `waktu_aktivitas` | `timestamptz` | tidak | `default now()` | Waktu kejadian |

## 3. Relasi & kardinalitas

| Relasi | Kardinalitas | Aksi hapus | Catatan |
|---|---|---|---|
| `tb_user` → `tb_kendaraan` | 1 : N (opsional) | `set null` | Kendaraan tetap ada walau penginput dihapus |
| `tb_user` → `tb_transaksi` | 1 : N | `restrict` | Riwayat transaksi tidak boleh kehilangan petugas |
| `tb_user` → `tb_log_aktivitas` | 1 : N (opsional) | `set null` | Audit tetap tersimpan |
| `tb_kendaraan` → `tb_transaksi` | 1 : N | `restrict` | Riwayat kendaraan dilindungi |
| `tb_tarif` → `tb_transaksi` | 1 : N | `restrict` | Tarif yang dipakai tidak boleh hilang |
| `tb_area_parkir` → `tb_transaksi` | 1 : N | `restrict` | Area yang dipakai tidak boleh hilang |

## 4. Index

| Index | Definisi | Alasan |
|---|---|---|
| `idx_trx_status` | `tb_transaksi(status)` | Filter transaksi aktif/selesai |
| `idx_trx_waktu_masuk` | `tb_transaksi(waktu_masuk desc)` | Daftar transaksi terbaru |
| `idx_trx_waktu_keluar` | `tb_transaksi(waktu_keluar desc) where status='keluar'` | Rekap rentang & urutan keluar |
| `idx_trx_kendaraan` | `tb_transaksi(id_kendaraan)` | Cek transaksi aktif per kendaraan |
| `idx_trx_area` | `tb_transaksi(id_area)` | Relasi area |
| `idx_log_waktu` | `tb_log_aktivitas(waktu_aktivitas desc)` | Filter & urutan log |
| `idx_log_user` | `tb_log_aktivitas(id_user)` | Filter pelaku |
| `idx_kendaraan_plat` | `tb_kendaraan(plat_nomor)` | Pencarian plat |
| `uq_trx_aktif_kendaraan` | unique `tb_transaksi(id_kendaraan) where status='masuk'` | Satu kendaraan hanya satu transaksi aktif |

## 5. Keputusan desain

1. **`timestamptz` menggantikan `datetime`.** Spec 4.1 mengizinkan; ini mencegah pergeseran hari saat server memakai UTC dan filter rekap memakai Asia/Jakarta.
2. **Hash password 32-byte.** Total string `scrypt$` (7) + salt 16 hex + `$` (1) + digest 64 hex = 88 karakter, aman di `varchar(100)`. Hash scrypt default 64 byte akan melebihi kolom.
3. **Snapshot tarif.** `tb_transaksi.id_tarif` menyimpan tarif yang berlaku saat masuk; perubahan tarif tidak mengubah transaksi lama.
4. **Partial unique index transaksi aktif.** ERD PDF tidak memuatnya, tetapi tanpa ini dua permintaan masuk bersamaan dapat membuat dua transaksi aktif untuk satu kendaraan. Index ini adalah pengaman terakhir setelah cek aplikasi.
5. **FK `restrict` pada data yang punya riwayat.** Admin tidak dapat menghapus area/kendaraan/tarif/user yang sudah dipakai; nonaktifkan user sebagai gantinya.
6. **`id_user` kendaraan `set null`.** Penginput bukan pemilik data; kendaraan harus tetap ada bila akun petugas dihapus.
7. **`terisi` bukan kolom turunan.** PDF meminta kolom ini; aplikasi menjaganya dalam transaksi DB dan menyediakan koreksi manual area untuk kondisi darurat.
8. **`tb_log_aktivitas.aktivitas` varchar(100).** Service memotong teks ke 100 karakter agar tidak gagal karena deskripsi panjang.

## 6. Normalisasi

- Setiap tabel memiliki primary key dan tidak ada grup berulang.
- `jenis_kendaraan` pada tarif dan kendaraan berupa teks terkontrol; tarif unik per jenis sehingga tidak ada duplikasi harga.
- `tb_transaksi` menyimpan FK, bukan salinan nama area/kendaraan/petugas, kecuali `id_tarif` yang sengaja menjadi snapshot harga.
- Denormalisasi terkontrol: `tb_area_parkir.terisi` adalah counter operasional untuk menghindari `count(*)` setiap kali halaman dibuka. Konsistensinya diuji `db/self-check.mjs` (jumlah transaksi aktif = total `terisi`).

## 7. Cara membuat database

```bash
# PostgreSQL
createdb parkirin
psql -d parkirin -f db/schema.sql
psql -d parkirin -f db/seed.sql

# Verifikasi
psql -d parkirin -c '\dt'
node db/self-check.mjs
```

Untuk PGlite, skema dan seed dijalankan otomatis saat pertama kali aplikasi start (lihat `docs/MANUAL.md`).
