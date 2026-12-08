# PRD — Parkirin (Aplikasi Parkir 3 Peran)

| Atribut | Nilai |
|---|---|
| Produk | Parkirin |
| Paket | UKK RPL 2026 — P2 (SPK P2-25/26, KM25.4.1.1) |
| Versi dokumen | 1.0 |
| Tanggal | 7 Desember 2026 |
| Stack | Next.js 16 App Router, React 19, TypeScript, PostgreSQL / PGlite, Tailwind tidak dipakai (CSS modular) |
| Status | Selesai untuk ruang lingkup UKK |

---

## 1. Ringkasan

Parkirin adalah aplikasi web pengelolaan parkir untuk tiga peran: **Admin**, **Petugas**, dan **Owner**. Admin mengelola data induk dan membaca jejak audit; Petugas mencatat kendaraan masuk/keluar dan mencetak struk; Owner membaca rekap pendapatan pada rentang tanggal yang dipilih.

Masalah yang diselesaikan: pencatatan parkir manual rawan hilang, biaya tidak konsisten, kapasitas area tidak terkontrol, dan pemilik usaha tidak mendapat angka pendapatan yang cepat dipercaya. Parkirin memusatkan pencatatan, menghitung biaya secara deterministik, menjaga konsistensi kapasitas area dalam transaksi database, dan menyediakan rekap yang dapat difilter.

## 2. Tujuan & ukuran keberhasilan

1. Petugas dapat mencatat satu kendaraan masuk atau keluar dalam kurang dari satu menit.
2. Biaya keluar selalu sama untuk data yang sama: `ceil(durasi) × tarif`, minimal 1 jam.
3. Kapasitas area tidak pernah terlampaui dan jumlah `terisi` konsisten dengan transaksi aktif.
4. Owner dapat menjawab “berapa pendapatan tanggal X–Y” tanpa menghitung manual.
5. Setiap aksi penting dapat ditelusuri kembali melalui log.
6. `npm run check`, `npm run lint`, dan `npm run build` lulus.

## 3. Pengguna & peran

| Peran | Kebutuhan utama | Hak akses |
|---|---|---|
| Admin | Data induk rapi, akun terkendali, audit trail | CRUD user, tarif, area, kendaraan; baca log; dashboard admin |
| Petugas | Input cepat, kapasitas akurat, struk siap cetak | Transaksi masuk/keluar; lihat area & kendaraan; cetak struk |
| Owner | Angka pendapatan per periode | Dashboard owner dan rekap transaksi; **tidak** mencetak struk (sesuai PDF) |

Hak akses diputuskan di server. Menyembunyikan menu di UI bukan kontrol keamanan.

## 4. Ruang lingkup

### 4.1 Termasuk

- Login/logout dengan cookie sesi HttpOnly.
- Dashboard untuk ketiga peran.
- CRUD user (termasuk nonaktifkan), tarif, area, kendaraan.
- Log aktivitas dengan filter tanggal, pelaku, dan kata kunci.
- Transaksi masuk/keluar dengan kapasitas area dan biaya otomatis.
- Struk parkir yang dapat dicetak dari browser.
- Rekap owner: harian/bulanan/kustom, ringkasan, tren, rincian, ekspor CSV.
- Seed data demo, self-check database, 6 suite tes otomatis.
- Dokumentasi PRD, ERD, flowchart/pseudocode, manual, evaluasi, modul.

### 4.2 Tidak termasuk

- Pembayaran online / payment gateway.
- Reservasi tempat parkir.
- Multi-cabang / multi-tenant.
- Aplikasi mobile native.
- Hardware gate, kamera LPR, atau sensor IoT.
- Manajemen tarif bertingkat (progresif) atau tarif malam.
- Reset kata sandi mandiri via email.

## 5. Fitur & user story

### 5.1 Autentikasi

- **US-A1** Sebagai pengguna, saya dapat masuk dengan username dan kata sandi agar mendapat ruang kerja sesuai peran.
- **US-A2** Sebagai pengguna, saya dapat keluar agar sesi di perangkat ini berakhir.
- **US-A3** Sebagai admin, saya dapat menonaktifkan akun agar orang yang berhenti tidak bisa masuk.

Kriteria terima:

- Login valid mengarah ke `/admin`, `/petugas`, atau `/owner`.
- Kata sandi salah dan username tidak dikenal memberi pesan umum yang sama.
- Akun `status_aktif = false` ditolak saat login dan sesi lamanya langsung tidak berlaku.
- Cookie `parkirin_session` HttpOnly, SameSite=Lax, berlaku 12 jam; token ditandatangani HMAC-SHA256.
- Logout menghapus cookie dan mencatat aktivitas.

### 5.2 Admin — data induk

- **US-B1** CRUD user dengan peran dan status aktif.
- **US-B2** CRUD tarif per jenis kendaraan.
- **US-B3** CRUD area dengan kapasitas dan indikator terisi.
- **US-B4** CRUD kendaraan dengan plat unik.
- **US-B5** Melihat log aktivitas dan memfilternya.

Kriteria terima:

- Validasi wajib isi, tipe angka, panjang teks, dan keunikan tampil sebagai pesan yang dapat dibaca.
- User yang punya riwayat transaksi tidak dapat dihapus; nonaktifkan sebagai gantinya.
- Area/kendaraan/tarif yang sudah dipakai transaksi tidak dapat dihapus.
- Admin tidak dapat menonaktifkan, menurunkan peran, atau menghapus akunnya sendiri.
- Minimal satu admin aktif harus tetap ada.
- Setiap perubahan menulis log.

### 5.3 Petugas — transaksi

- **US-C1** Mencatat kendaraan masuk, baik kendaraan terdaftar maupun plat baru.
- **US-C2** Memproses kendaraan keluar dan melihat biaya.
- **US-C3** Mencetak struk setelah kendaraan keluar.

Kriteria terima:

- Transaksi masuk mengisi `waktu_masuk`, `status='masuk'`, `id_tarif` sesuai jenis kendaraan, `id_user` petugas, dan menambah `terisi` tepat 1.
- Area penuh ditolak dengan pesan jelas; kendaraan baru yang gagal tidak tersimpan.
- Satu kendaraan tidak boleh punya dua transaksi aktif.
- Transaksi keluar mengisi `waktu_keluar`, `durasi_jam`, `biaya_total`, `status='keluar'`, dan mengurangi `terisi` tepat 1.
- Keluar dua kali (termasuk dua permintaan bersamaan) hanya berhasil sekali.
- Waktu keluar sebelum waktu masuk ditolak dan transaksi tetap aktif.
- Struk hanya tersedia untuk transaksi `keluar`.

### 5.4 Owner — rekap

- **US-D1** Melihat ringkasan pendapatan bulan berjalan.
- **US-D2** Memilih rentang tanggal dan pengelompokan harian/bulanan.
- **US-D3** Mengunduh rincian rekap sebagai CSV.

Kriteria terima:

- Total pendapatan = jumlah `biaya_total` transaksi `keluar` dengan `waktu_keluar` di dalam rentang.
- Transaksi di luar rentang tidak ikut.
- Tanggal ditafsirkan sebagai hari kalender **Asia/Jakarta**.
- Rentang terbalik atau tanggal tidak valid ditolak.
- Owner tidak dapat membuka area petugas atau admin.

### 5.5 Log aktivitas

- **US-E1** Admin dapat menelusuri siapa melakukan apa dan kapan.

Kriteria terima:

- Login, logout, CRUD, transaksi masuk/keluar tercatat.
- Log diurutkan waktu menurun dan dipaginasi (`limit`).
- Filter pelaku, kata kunci, dan tanggal bekerja.
- Log user yang dihapus tetap ada dengan nama kosong (`on delete set null`).
- Hanya admin yang dapat membaca endpoint log.

## 6. Aturan bisnis & asumsi terbuka

| # | Aturan | Sumber |
|---|---|---|
| 1 | Biaya = `tarif_per_jam × max(1, ceil((keluar − masuk) / 1 jam))` | Asumsi; PDF tidak merinci |
| 2 | Tarif diambil dari `id_tarif` yang dicatat saat masuk (snapshot), sehingga perubahan tarif tidak mengubah transaksi berjalan | Asumsi |
| 3 | `terisi` bertambah/berkurang otomatis; koreksi manual area hanya untuk darurat | Asumsi |
| 4 | `tb_kendaraan.id_user` = petugas/admin yang menginput kendaraan | Asumsi (garis relasi tidak ada di ERD PDF) |
| 5 | Struk memuat ID, plat, jenis, pemilik, area, masuk–keluar, durasi, tarif, total, petugas, waktu cetak | Asumsi |
| 6 | Zona waktu operasional Asia/Jakarta; kolom memakai `timestamptz` | Keputusan teknis (spec 4.1 mengizinkan) |
| 7 | Minimal satu jam; 61 menit = 2 jam; 121 menit = 3 jam | Asumsi |
| 8 | Satu kendaraan hanya boleh punya satu transaksi aktif (partial unique index) | Tambahan integritas |
| 9 | User/area/kendaraan/tarif yang sudah dipakai transaksi tidak dihapus (restrict) | Tambahan integritas |
| 10 | Admin terakhir tidak boleh dinonaktifkan/dihapus | Tambahan keamanan operasional |

Angka seed (motor Rp2.000/jam, mobil Rp5.000/jam, lainnya Rp10.000/jam) adalah **data contoh**, bukan ketentuan soal.

## 7. Kebutuhan non-fungsional

### Keamanan

- Kata sandi: scrypt + salt acak, digest 32 byte, disimpan sebagai `scrypt$salt$hex`.
- Sesi: HMAC-SHA256 atas payload `{id, exp}`, cookie HttpOnly + SameSite=Lax; `Secure` di produksi non-localhost.
- `AUTH_SECRET` minimal 32 karakter wajib di produksi; fallback dev hanya untuk lokal/test.
- Setiap endpoint mutasi memeriksa Origin dan `Sec-Fetch-Site`.
- Otorisasi berlapis: proxy → layout `RoleGuard` → API `requireRole` → service `assertActorRole`.
- Query selalu berparameter; tidak ada string SQL dari input pengguna.
- Header keamanan: CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, COOP; HSTS di produksi.
- Halaman dan API tidak di-cache (`no-store` untuk respons API).

### Performa

- Index pada `status`, `waktu_masuk`, `waktu_keluar` (partial), `id_kendaraan`, `id_area`, `waktu_aktivitas`, `id_user` log, dan `plat_nomor`.
- Semua daftar memakai `limit`; rekap dan log dipaginasi.
- Rekap memakai agregasi SQL, bukan looping di aplikasi.

### UX & aksesibilitas

- Target sentuh minimal 44 px, kontras AA, fokus terlihat.
- Status memakai teks + ikon/titik, bukan warna saja.
- Dialog konfirmasi memakai `role="alertdialog"`, bukan `window.confirm`.
- Empty state, loading skeleton, dan pesan error berbahasa Indonesia.
- Layout responsif hingga lebar 360 px; struk punya CSS `@media print`.

### Kompatibilitas

- Node.js 20.9+ (diuji Node 24), npm 10+.
- PostgreSQL 14+ (diuji 16.15) atau PGlite 0.5.16 tanpa server.
- Browser modern (Chromium/Firefox/Safari versi terbaru).

## 8. Arsitektur ringkas

```text
Browser (React 19, client components)
   │ fetch JSON / navigasi
   ▼
proxy.ts  ── cek sesi & peran per prefiks route
   ▼
App Router (server components) ── RoleGuard / requireRole
   ▼
API route handlers ── assertSameOrigin, requireRole, zod
   ▼
Service layer ── aturan bisnis + assertActorRole + activity log
   ▼
DB adapter ── PostgreSQL (pg Pool)  atau  PGlite (file/in-memory)
   ▼
tb_user, tb_tarif, tb_area_parkir, tb_kendaraan,
tb_transaksi, tb_log_aktivitas
```

Transaksi tulis memakai `withTransaction`: `BEGIN` → kunci baris area (`FOR UPDATE`) → validasi → tulis → `COMMIT`/`ROLLBACK`.

## 9. Pemetaan kriteria terima spec

| # | Kriteria | Status | Bukti |
|---|---|---|---|
| 1 | Login 3 role, password salah ditolak | Lulus | `tests/auth.test.mjs` (8) |
| 2 | Akses lintas peran ditolak | Lulus | `tests/authorization.test.mjs` (5), proxy, RoleGuard |
| 3 | Logout menghapus sesi | Lulus | smoke test + `tests/auth` |
| 4 | User nonaktif tidak bisa login | Lulus | `tests/auth` |
| 5 | CRUD admin + validasi | Lulus | `tests/crud-admin.test.mjs` (23) |
| 6 | Non-admin ditolak di API | Lulus | `tests/authorization` |
| 7 | Hapus data terpakai ditolak | Lulus | `db/self-check.mjs`, `tests/crud-admin` |
| 8 | Masuk menambah terisi | Lulus | `tests/transaksi.test.mjs` |
| 9 | Keluar menghitung biaya & mengurangi terisi | Lulus | `tests/transaksi` |
| 10 | Area penuh ditolak | Lulus | `tests/transaksi` |
| 11 | Dobel keluar ditolak | Lulus | `tests/transaksi` (termasuk race) |
| 12 | Struk lengkap & print-friendly | Lulus | `tests/struk-rekap`, halaman `/petugas/struk/[id]` |
| 13 | Rekap rentang & total | Lulus | `tests/struk-rekap` (9) |
| 14 | Log terisi & hanya admin | Lulus | `tests/log.test.mjs` (8) |
| 15 | Index + limit, bukti EXPLAIN | Lulus | `docs/EVALUASI_DEBUGGING.md` |
| 16 | Build, tsc, minimal 5 tes | Lulus | 6 suite, 70 pemeriksaan + 12 self-check |
| 17 | Dokumen wajib lengkap | Lulus | folder `docs/` + README |

## 10. Risiko & mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Dua petugas memproses kendaraan sama | Dobel transaksi / biaya ganda | Kunci baris, conditional update, unique index transaksi aktif |
| Area penuh saat bersamaan | Overcapacity | `SELECT … FOR UPDATE`, update `where terisi < kapasitas`, rollback |
| Zona waktu server berbeda | Rekap harian salah | `timestamptz` + filter `AT TIME ZONE 'Asia/Jakarta'` |
| `AUTH_SECRET` lemah/absen | Sesi dapat dipalsukan / app gagal | Wajib 32+ karakter, fallback hanya non-produksi |
| PGlite kehabisan RAM di VPS kecil | Aplikasi gagal start | Gunakan PostgreSQL untuk produksi; tes mendukung `DATABASE_URL` |
| Tarif berubah saat kendaraan masih parkir | Biaya berubah tanpa disadari | Tarif disimpan per transaksi (snapshot `id_tarif`) |
| Log dihapus bersama user | Audit hilang | `on delete set null`, log tetap ada |
| Tidak ada rate limit login | Percobaan password masif | Catat sebagai rencana pengembangan; gunakan reverse proxy/WAF |

## 11. Glosarium

- **Transaksi aktif** — baris `tb_transaksi` dengan `status='masuk'`.
- **Okupansi** — `terisi / kapasitas`.
- **Rekap** — agregasi transaksi selesai pada rentang tanggal.
- **Snapshot tarif** — `id_tarif` yang melekat pada transaksi, bukan harga terkini.
- **RoleGuard** — komponen server yang memaksa peran pada satu ruang kerja.
