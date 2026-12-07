# Manual Penggunaan & Instalasi — Parkirin

Panduan ini mencakup cara menjalankan aplikasi, menyiapkan database, akun demo, panduan tiap peran, pengujian, dan troubleshooting.

## 1. Prasyarat

| Kebutuhan | Versi |
|---|---|
| Node.js | 20.9 atau lebih baru (diuji Node 24.23) |
| npm | 10+ |
| PostgreSQL | 14+ (opsional; diuji 16.15) |
| OS | Linux/macOS/Windows (perintah psql sama) |
| RAM | Minimal 1 GB bebas bila memakai PGlite; PostgreSQL lebih hemat untuk produksi |

## 2. Instalasi

```bash
cd parkirin
npm install
cp .env.example .env
```

Isi `.env`. Pilihan database:

### Opsi A — PostgreSQL (disarankan untuk produksi)

```bash
# Buat role & database (jalankan sebagai superuser postgres)
sudo -u postgres psql -c "CREATE ROLE parkirin LOGIN PASSWORD 'parkirin';"
sudo -u postgres createdb -O parkirin parkirin

# Terapkan skema & data contoh
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/schema.sql
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/seed.sql
```

`.env`:

```dotenv
DATABASE_URL=postgresql://parkirin:parkirin@127.0.0.1:5432/parkirin
AUTH_SECRET=hasil-openssl-rand-base64-48
```

> PostgreSQL **tidak** menjalankan `db/schema.sql` otomatis secara default. Jalankan manual seperti di atas. Untuk demo cepat, `PARKIRIN_AUTO_SCHEMA=1` akan membuat skema + seed hanya jika tabel `tb_user` belum ada — jangan dipakai di produksi.

### Opsi B — PGlite (tanpa server database)

Biarkan `DATABASE_URL` kosong/terkomentar. Saat aplikasi pertama kali menerima request, PGlite membuat database di `.data/pglite` lalu menjalankan `db/schema.sql` + `db/seed.sql` otomatis.

```dotenv
# DATABASE_URL=
AUTH_SECRET=hasil-openssl-rand-base64-48
```

PGlite adalah PostgreSQL yang dikompilasi ke WebAssembly; ia membutuhkan RAM lebih besar daripada PostgreSQL native. Jika proses dihentikan karena kehabisan memori, gunakan Opsi A.

## 3. Menjalankan aplikasi

```bash
npm run dev          # pengembangan, http://localhost:3000
npm run build        # build produksi
npm run start        # menjalankan hasil build
```

`next start` memakai `NODE_ENV=production`. `AUTH_SECRET` wajib diisi; cookie otomatis `Secure` bila host bukan `localhost`/`127.0.0.1` (gunakan HTTPS di produksi).

## 4. Akun demo

Semua akun dan angka pada seed adalah **data contoh**. Ganti kata sandi sebelum produksi.

| Peran | Username | Kata sandi | Tujuan setelah login |
|---|---|---|---|
| Admin | `admin` | `Admin#2026` | `/admin` |
| Petugas | `petugas` | `Petugas#2026` | `/petugas` |
| Owner | `owner` | `Owner#2026` | `/owner` |

Kata sandi disimpan sebagai hash scrypt. Tidak ada halaman “lupa kata sandi”; admin dapat mengubah kata sandi lewat menu User.

## 5. Panduan per peran

### 5.1 Admin

1. Masuk sebagai `admin`.
2. **Dashboard** menampilkan kendaraan terdaftar, transaksi hari ini, okupansi area, pendapatan hari ini, dan aktivitas terakhir.
3. **User** — tambah/ubah akun, pilih peran, nonaktifkan akun. Akun dengan riwayat transaksi tidak bisa dihapus; nonaktifkan saja.
4. **Tarif** — satu baris per jenis kendaraan. Tarif yang sudah dipakai transaksi tidak bisa dihapus.
5. **Area Parkir** — atur kapasitas. Jumlah terisi berubah otomatis saat transaksi; koreksi manual hanya untuk darurat.
6. **Kendaraan** — data induk dengan plat unik. Petugas juga bisa mendaftarkan plat baru saat transaksi.
7. **Log Aktivitas** — filter tanggal, pelaku, dan kata kunci. Log bersifat baca saja.

Catatan: admin tidak dapat menonaktifkan/menghapus akunnya sendiri, dan sistem menolak bila tidak ada admin aktif tersisa.

### 5.2 Petugas

1. Masuk sebagai `petugas`.
2. Dashboard menampilkan kendaraan aktif, okupansi, transaksi selesai hari ini, dan pendapatan hari ini.
3. Buka **Transaksi**.
4. **Kendaraan masuk**:
   - Pilih area yang belum penuh.
   - Pilih kendaraan terdaftar, atau klik “Kendaraan baru” lalu isi plat/jenis/warna/pemilik.
   - Klik **Catat masuk**. Waktu masuk diisi server.
5. **Kendaraan keluar**:
   - Pada panel “Sedang parkir”, klik **Keluar**.
   - Konfirmasi. Sistem menghitung durasi dan biaya, mengurangi kapasitas, lalu membuka struk.
6. **Cetak struk**: halaman struk menampilkan rincian. Klik **Cetak struk** (`window.print()`); CSS print menyembunyikan navigasi dan tombol. Untuk mencetak ulang, buka **Riwayat transaksi → Cetak**.

Jika area penuh, tombol area tidak dapat dipilih dan server tetap menolak dengan pesan jelas.

### 5.3 Owner

1. Masuk sebagai `owner`.
2. Dashboard menampilkan pendapatan bulan berjalan, rata-rata transaksi, kendaraan aktif, grafik harian, dan transaksi terakhir.
3. Buka **Rekap**.
4. Pilih preset (Hari ini / 7 hari / Bulan ini / Bulan lalu) atau isi tanggal **Dari** dan **Sampai**.
5. Pilih pengelompokan Otomatis, Harian, atau Bulanan, lalu **Terapkan**.
6. Ringkasan, grafik tren, dan rincian diperbarui. **Unduh CSV** mengekspor halaman rincian yang sedang tampil.
7. Gunakan tombol Sebelumnya/Berikutnya untuk halaman rincian.

Rekap hanya menghitung transaksi `keluar`; transaksi yang masih parkir belum menjadi pendapatan.

## 6. Pengujian & pemeriksaan

```bash
npm run db:self-check   # 12 pemeriksaan skema/seed/constraint
npm run test            # 6 suite tes otomatis
npm run check           # self-check + 6 suite + tsc --noEmit
npm run lint            # ESLint
npm run build           # build Next.js
```

Tes memakai `PARKIRIN_TEST_DATABASE_URL` bila diset, lalu `DATABASE_URL`; jika keduanya kosong, tes membuat PGlite in-memory. File `.env` dimuat otomatis oleh `tests/helpers.mjs` dan `db/self-check.mjs` bila ada.

> Tes **menghapus schema `public`** pada database yang ditunjuk. Jangan arahkan `PARKIRIN_TEST_DATABASE_URL` ke database produksi.

Untuk menjalankan tes terhadap PostgreSQL lokal:

```bash
createdb -O parkirin parkirin_test
PARKIRIN_TEST_DATABASE_URL=postgresql://parkirin:parkirin@127.0.0.1:5432/parkirin_test npm run test
```

## 7. Struktur proyek

```text
app/
  (workspace)/           # layout + halaman admin, petugas, owner
  api/                   # route handler JSON
  components/            # AppShell, DataTable, CrudManager, dll.
  login/                 # halaman & form login
  globals.css            # desain, responsif, CSS print
db/
  schema.sql             # DDL 6 tabel + index
  seed.sql               # data contoh idempoten
  self-check.mjs         # verifikasi skema & constraint
docs/
  PRD.md, ERD.md, FLOWCHART_PSEUDOCODE.md,
  MANUAL.md, MODUL.md, EVALUASI_DEBUGGING.md
lib/
  server/                # auth, db adapter, service, error, validasi
  format.ts, types.ts
tests/                   # 6 suite .mjs
proxy.ts                 # penjaga sesi/peran per prefiks route
```

## 8. Reset data

PostgreSQL:

```bash
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin \
  -c 'drop schema public cascade; create schema public;' \
  -f db/schema.sql -f db/seed.sql
```

PGlite:

```bash
rm -rf .data/pglite
npm run dev   # skema + seed dibuat ulang saat request pertama
```

## 9. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Login 403 `INVALID_ORIGIN` | Origin berbeda (IP vs domain, proxy tidak meneruskan header) | Akses lewat origin yang sama; set `X-Forwarded-Host` dan `X-Forwarded-Proto` di reverse proxy |
| 500 `AUTH_SECRET belum dikonfigurasi` | Produksi tanpa `AUTH_SECRET` | Isi `AUTH_SECRET` minimal 32 karakter, restart |
| Semua sesi logout setelah restart | `AUTH_SECRET` berubah | Gunakan secret tetap |
| `relation "tb_user" does not exist` | PostgreSQL belum dimigrasi | Jalankan `psql -f db/schema.sql` |
| PGlite mati / exit 137 | RAM tidak cukup | Gunakan PostgreSQL (`DATABASE_URL`) |
| `EADDRINUSE` | Port 3000 dipakai | `npm run dev -- -p 3001` |
| Rekap kosong | Tanggal di luar data, atau transaksi masih `masuk` | Periksa rentang Asia/Jakarta dan status keluar |
| Login gagal padahal password benar | Akun nonaktif atau seed belum dijalankan | Aktifkan lewat admin; jalankan `db/seed.sql` |
| Build kehabisan memori | VPS kecil | Tambah swap/RAM, hentikan proses lain, atau `NODE_OPTIONS=--max-old-space-size=768` |

## 10. Catatan produksi

1. Ganti seluruh kata sandi demo dan hapus data contoh bila perlu.
2. Wajib HTTPS; cookie `Secure` aktif otomatis untuk host non-localhost.
3. Jalankan migrasi manual; jangan set `PARKIRIN_AUTO_SCHEMA=1` di produksi karena akan menyisipkan seed.
4. Batasi akses database dan gunakan password kuat.
5. Backup rutin: `pg_dump -Fc parkirin > parkirin.dump`.
6. Letakkan di belakang reverse proxy yang meneruskan `Host`, `X-Forwarded-Host`, dan `X-Forwarded-Proto`.
7. Pertimbangkan rate limit login di reverse proxy/WAF (belum dibangun di aplikasi).
