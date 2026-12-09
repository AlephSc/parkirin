# Evaluasi & Debugging — Parkirin

Dokumen ini adalah laporan evaluasi singkat yang diminta soal: **bug yang ditemukan dan diperbaiki**, **batasan yang belum diselesaikan**, **rencana pengembangan**, dan **bukti pengujian** (termasuk `EXPLAIN` untuk query rekap/log).

Tanggal evaluasi: **7 Desember 2026**  
Lingkungan: Node.js **24.23.0**, npm **11.21.3**, PostgreSQL **16.15**, Next.js **16.4.6**, React **19.3.1**, TypeScript **5.9.3**.

---

## 1. Ringkasan hasil

| Pemeriksaan | Hasil |
|---|---|
| `npm run check` (self-check + 7 suite + `tsc --noEmit`) | **Lulus**, exit 0 |
| `npm run lint` (ESLint 9 + eslint-config-next) | **Lulus**, 0 error / 0 warning |
| `npm run build` (Next.js production) | **Lulus**, 25 route ter-generate |
| Self-check database | **12/12** pemeriksaan lulus |
| Suite otomatis | **7 suite, 76/76** pemeriksaan lulus |
| Smoke test HTTP (`next start`) | Login, otorisasi, CRUD, masuk, keluar, struk, rekap, log, logout — sesuai harapan |

Tidak ada bug terbuka yang menghalangi kriteria terima spec. Batasan yang tersisa bersifat lingkungan atau fitur di luar ruang lingkup (bagian 4–5).

---

## 2. Bug/temuan teknis dan perbaikannya

### B1 — Origin check menolak request HTTP lokal saat `next start`

- **Gejala:** `POST /api/auth/login` mengembalikan **403 `INVALID_ORIGIN`** pada smoke test `http://127.0.0.1:3100`, walaupun `Origin` sudah sama.
- **Penyebab:** `requestOrigin()` memakai `https` sebagai default ketika `NODE_ENV=production`, sehingga origin yang diharapkan menjadi `https://127.0.0.1:3100` sedangkan browser/curl mengirim `http://…`.
- **Perbaikan:** origin diturunkan dari `x-forwarded-proto` bila ada, lalu dari skema URL permintaan; default `https` hanya dipakai bila informasi itu benar-benar tidak tersedia. Reverse proxy tetap didukung.
- **Verifikasi:** login smoke test menjadi **200**; header `Origin: http://evil.example` tetap ditolak **403**.
- **Berkas:** `lib/server/request.ts`.

### B2 — Hash scrypt melebihi kolom `varchar(100)`

- **Gejala (saat review skema):** hash scrypt default (64 byte digest) menghasilkan string `scrypt$<salt>$<hex>` lebih dari 100 karakter, tidak muat di `tb_user.password varchar(100)` sesuai ERD PDF.
- **Penyebab:** panjang digest default 64 byte → 128 karakter hex.
- **Perbaikan:** digest diperpendek menjadi **32 byte** (64 karakter hex); total hash **88 karakter** (`scrypt$` 7 + salt 16 + `$` 1 + digest 64). Verifikasi membaca panjang digest dari hash sehingga hash lama/baru tetap kompatibel.
- **Verifikasi:** `db/self-check.mjs` memverifikasi hash seed dengan `scryptSync` dan memastikan bukan plaintext; suite auth menguji login ketiga akun.
- **Berkas:** `lib/server/auth.ts`, `db/seed.sql`.

### B3 — Risiko dobel-keluar saat dua permintaan bersamaan

- **Gejala yang dicegah:** dua petugas/dua klik memproses transaksi yang sama; tanpa pengaman, area bisa berkurang dua kali dan biaya dihitung dua kali.
- **Perbaikan berlapis:**
  1. `SELECT … FOR UPDATE OF t` saat membaca transaksi.
  2. `UPDATE … WHERE id_parkir = $4 AND status = 'masuk' RETURNING …`; jika tidak ada baris, permintaan kedua ditolak `409 SUDAH_KELUAR`.
  3. Pengurangan `terisi` hanya jika `terisi > 0`.
- **Verifikasi:** `tests/transaksi.test.mjs` menjalankan **dua permintaan keluar bersamaan** dengan `Promise.allSettled`; hanya satu yang sukses, `terisi` berkurang tepat satu.
- **Berkas:** `lib/server/services/transaksi.ts`.

### B4 — Risiko dua transaksi aktif untuk satu kendaraan

- **Gejala yang dicegah:** dua permintaan masuk bersamaan untuk kendaraan yang sama dapat lolos pengecekan aplikasi dan membuat dua baris `status='masuk'`.
- **Perbaikan:** pengecekan di dalam transaksi database **dan** partial unique index:
  ```sql
  create unique index uq_trx_aktif_kendaraan
    on tb_transaksi (id_kendaraan) where status = 'masuk';
  ```
- **Verifikasi:** self-check menguji insert transaksi aktif kedua ditolak database; suite transaksi menguji kendaraan yang masih parkir tidak bisa masuk lagi.
- **Berkas:** `db/schema.sql`, `lib/server/services/transaksi.ts`.

### B5 — Filter tanggal rekap/log bergeser zona waktu

- **Gejala yang dicegah:** transaksi pukul 00:30 WIB masuk ke tanggal sebelumnya karena server memakai UTC.
- **Perbaikan:** kolom waktu memakai `timestamptz`; batas rentang dihitung sebagai hari kalender **Asia/Jakarta**:
  ```sql
  waktu_keluar >= (($1::date)::timestamp at time zone 'Asia/Jakarta')
  and waktu_keluar < ((($2::date + 1)::timestamp) at time zone 'Asia/Jakarta')
  ```
- **Verifikasi:** suite `struk-rekap` menguji rentang 1–7 Desember, transaksi di luar rentang, dan pengelompokan bulanan.
- **Berkas:** `db/schema.sql`, `lib/server/services/rekap.ts`, `lib/server/services/log.ts`.

### B6 — Parameter `idUser` pada dokumentasi API log

- **Gejala:** spec menulis `GET /api/log?…&idUser=`, sedangkan service internal memakai `id_user`.
- **Perbaikan:** route memetakan alias `idUser` → `id_user` tanpa mengubah kontrak internal; keduanya dapat dipakai.
- **Verifikasi:** smoke test `GET /api/log?dari=…&sampai=…&idUser=2` mengembalikan **200** dan hanya log petugas.
- **Berkas:** `app/api/log/route.ts`.

### B7 — Seed ganda menggelembungkan `terisi`

- **Gejala yang dicegah:** menjalankan `db/seed.sql` dua kali dapat menambah counter area lagi.
- **Perbaikan:** seed idempoten (`on conflict do nothing`), nilai `terisi` awal ditetapkan konsisten dengan dua transaksi aktif, dan self-check membandingkan `sum(terisi)` dengan jumlah transaksi `status='masuk'`.
- **Verifikasi:** self-check menjalankan schema + seed **dua kali** dan memastikan jumlah user/tarif/area/kendaraan/transaksi tidak berubah.
- **Berkas:** `db/seed.sql`, `db/self-check.mjs`.

### B8 — Warning ESLint `Unused eslint-disable directive`

- **Gejala:** `npx eslint .` memberi 1 warning pada deklarasi global pool PostgreSQL.
- **Perbaikan:** direktif yang tidak lagi diperlukan dihapus; aturan `no-var` tidak aktif untuk blok `declare global` pada konfigurasi saat ini.
- **Verifikasi:** `npm run lint` bersih (0 error, 0 warning).
- **Berkas:** `lib/server/db/pg.ts`, `eslint.config.mjs`.

### B9 — Temuan audit: batas bulan dashboard owner, validasi tanggal log, dan error FK `MASIH_DIPAKAI`

- **Gejala:** (1) `setUTCMonth` pada `2026-12-01T00:00:00+07:00` (`2026-11-30T17:00Z`) memotong 31 Desember pada ringkasan Owner; (2) `/api/log?dari=2026-02-31` lolos regex menuju Postgres `22007` → HTTP 500; (3) blok `catch` di `delete{User,Tarif,Area,Kendaraan}` memeriksa `MASIH_DIPAKAI` sebelum `mapDbError(error)`.
- **Perbaikan:** (1) diganti aritmetika kalender `rangeBulanUntuk(ym)` di `+07:00`; (2) validasi kalender `dateString` dipakai ulang di `log.ts` dan `rekap.ts`; (3) `mapDbError(error)` dipanggil sebelum memeriksa `MASIH_DIPAKAI`. Selain itu modal checkout petugas diberi `tone="primary"`, demo login digerbang env `PARKIRIN_SHOW_DEMO`, tautan `/admin` diarahkan ke `/admin/log`, target sentuh dinaikkan ke `>=44px`, dan `docs/MODUL.md` ditambahkan.
- **Verifikasi:** `tests/regression.test.mjs` (6 pemeriksaan) + `npm run check` (76 pemeriksaan) lulus.
- **Berkas:** `lib/server/services/{dashboard,log,users,tarif,area,kendaraan}.ts`, `lib/server/validate.ts`, `app/login/*`, `app/components/*`, `app/globals.css`, `docs/MODUL.md`.

---

### B10 — Folder `.data/` belum ada saat aplikasi dijalankan pada salinan fresh

- **Gejala:** `POST /api/auth/login` mengembalikan **500** dengan `ENOENT: no such file or directory, mkdir '.data\pglite'` saat aplikasi dijalankan pada salinan yang belum pernah dijalankan (folder `.data/` belum ada).
- **Penyebab:** PGlite hanya membuat folder terakhir pada path yang diberikan; folder induk `.data/` tidak pernah dibuat.
- **Perbaikan:** folder tujuan PGlite dibuat rekursif (`mkdir(dir, { recursive: true })`) sebelum PGlite diinisialisasi.
- **Verifikasi:** `/api/auth/login` kembali **200** pada salinan bersih tanpa `.data/`.
- **Berkas:** `lib/server/db/index.ts`.


### B11 — Domain kustom terpasang di Vercel tetapi tanpa sertifikat TLS (HTTPS gagal)

- **Gejala:** `http://parkir.leptopia.web.id/login` dilayani **200** (aplikasi & routing benar), tetapi `https://parkir.leptopia.web.id/login` gagal *TLS handshake* (`no peer certificate available`, koneksi ditutup tanpa sertifikat) sehingga browser menandai situs sebagai **Not secure**.
- **Penyebab:** domain kustom ditambahkan ke project Vercel **sebelum** record CNAME di Cloudflare siap dibuat. Vercel memverifikasi kepemilikan zona (`verified: true`) tetapi penerbitan sertifikat tidak diulang otomatis setelah DNS terisi.
- **Perbaikan:** domain dilepas dan dipasang ulang pada project (`DELETE` → `POST /v9/projects/:id/domains`). Vercel memverifikasi ulang CNAME yang sudah ada dan langsung menerbitkan sertifikat Let's Encrypt; padanan manual: Project → Domains → hapus domain → tambahkan kembali → ambil CNAME Cloudflare dari Recommended Value.
- **Verifikasi (produksi):** `openssl s_client` → `CN=parkir.leptopia.web.id`, issuer `Let's Encrypt YE1`, berlaku 9 Des 2026 – 9 Mar 2027; `http://` → **308** ke `https://`; `window.isSecureContext = true`; **nol** mixed content (`http://`) pada halaman login; cookie sesi `Secure; HttpOnly; SameSite=lax`.
- **Berkas:** konfigurasi project Vercel (tanpa perubahan kode aplikasi).

## 3. Bukti pengujian otomatis

Perintah:

```bash
npm run check   # self-check + 7 suite + tsc --noEmit
npm run lint
npm run build
```

### 3.1 Self-check database — 12 pemeriksaan

```text
PASS schema.sql + seed.sql dapat dijalankan dua kali (idempoten)
PASS enam tabel utama tersedia
PASS seed dua kali tidak menggandakan data (3 user, 3 tarif, 3 area, 3 kendaraan, 5 transaksi)
PASS hash kata sandi admin seed cocok dengan scrypt dan bukan plaintext
PASS jumlah area terisi = transaksi aktif dan tidak melebihi kapasitas
PASS username unik ditolak database
PASS plat nomor unik ditolak database
PASS role di luar admin/petugas/owner ditolak
PASS tarif negatif ditolak
PASS transaksi keluar tanpa waktu keluar/durasi/biaya ditolak
PASS kendaraan yang masih parkir tidak bisa masuk dua kali
PASS hapus area/kendaraan/user yang punya riwayat transaksi ditolak (restrict)

Self-check lulus: 12 pemeriksaan.
Database uji: PostgreSQL
```

### 3.2 Suite otomatis — 76 pemeriksaan

| Suite | Fokus | Jumlah | Hasil |
|---|---|---:|---|
| `tests/auth.test.mjs` | Login 3 peran, pesan umum, user nonaktif, token rusak, log login | 8 | Lulus |
| `tests/authorization.test.mjs` | Otorisasi server-side lintas peran (API/service) | 5 | Lulus |
| `tests/crud-admin.test.mjs` | CRUD user/tarif/area/kendaraan, validasi, FK restrict, log | 23 | Lulus |
| `tests/transaksi.test.mjs` | Masuk/keluar, ceiling biaya, area penuh, race dobel-keluar | 17 | Lulus |
| `tests/struk-rekap.test.mjs` | Kelengkapan struk, rentang rekap, pagination, validasi tanggal | 9 | Lulus |
| `tests/log.test.mjs` | Isi log, filter waktu/pelaku/kata kunci, limit, user terhapus | 8 | Lulus |
| `tests/regression.test.mjs` | Regresi audit: batas bulan `+07:00`, tanggal log, pesan `MASIH_DIPAKAI` | 6 | Lulus |
| **Total** | | **76** | **Lulus** |

Contoh keluaran ringkas:

```text
Auth & sesi: 8 pemeriksaan lulus.
Otorisasi server-side per peran: 5 pemeriksaan lulus.
CRUD admin & validasi relasi: 23 pemeriksaan lulus.
Transaksi masuk/keluar, kapasitas, dan anti dobel-keluar: 17 pemeriksaan lulus.
Struk parkir & rekap rentang waktu owner: 9 pemeriksaan lulus.
Log aktivitas, filter, dan limit: 8 pemeriksaan lulus.
Regresi audit (batas bulan, tanggal log, FK MASIH_DIPAKAI): 6 pemeriksaan lulus.
```

`tsc --noEmit` selesai tanpa error. Build produksi:

```text
✓ Compiled successfully
✓ Finished TypeScript
✓ Generating static pages (25/25)
BUILD_EXIT=0
```

### 3.3 Smoke test HTTP (`next start -p 3100`)

| Skenario | Hasil |
|---|---|
| `GET /login` | 200 |
| Login admin/petugas/owner | 200, cookie sesi HttpOnly |
| Petugas membuka `/admin` | 307 → `/petugas` |
| Owner membuka `/petugas` | 307 → `/owner` |
| Petugas memanggil `/api/users` | 403 `FORBIDDEN` |
| Tanpa cookie memanggil `/api/users` | 401 |
| Login password salah | 401 `INVALID_CREDENTIALS` |
| Origin asing | 403 `INVALID_ORIGIN` |
| Admin membuka halaman dashboard | 200 |
| Petugas mencatat kendaraan baru masuk | 201, `id_parkir` dibuat, area bertambah |
| Petugas memproses keluar | 200, `durasi_jam=1`, `biaya_total=5000` |
| Halaman `/petugas/struk/6` | 200, memuat plat dan total |
| Struk transaksi masih aktif | 409 `BELUM_KELUAR` |
| Owner membuka `/owner` dan `/owner/rekap` | 200 |
| Owner memanggil `/api/rekap?dari=2026-12-01&sampai=2026-12-07` | 200, total sesuai data |
| Log dengan `idUser=2` | 200, hanya aktivitas petugas |
| Logout lalu membuka `/admin` | 307 → `/login` |
| `GET /api/auth/me` setelah logout | 401 |

Header keamanan ikut terkirim pada halaman: `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.

---

## 4. Bukti index dan `LIMIT` (`EXPLAIN ANALYZE`)

### 4.1 Dataset uji

Dibuat database terpisah `parkirin_explain` dari `db/schema.sql` + `db/seed.sql`, lalu ditambah:

- **120.000** transaksi selesai (`status='keluar'`) tersebar pada ±83 hari terakhir,
- **200.000** baris log aktivitas,
- `ANALYZE` pada kedua tabel.

Query yang diuji sama dengan query service (`lib/server/services/rekap.ts`, `lib/server/services/log.ts`), rentang **1–7 Desember 2026** (7 hari, ±9.810 transaksi dalam jendela ini).

### 4.2 Hasil sebelum vs sesudah index

| Query | Tanpa index | Dengan index | Perbaikan |
|---|---:|---:|---|
| Rekap ringkasan 7 hari (`count/sum/avg/count distinct`) | **45,304 ms** — `Seq Scan` 120.005 baris | **15,306 ms** — `Index Scan using idx_trx_waktu_keluar`, 139 buffer | ±3× lebih cepat |
| Daftar log 7 hari `ORDER BY waktu DESC LIMIT 15` | **72,085 ms** — `Parallel Seq Scan` + sort | **0,217 ms** — `Index Scan using idx_log_waktu`, `Limit` berhenti di 15 baris | ±330× lebih cepat |
| Detail rekap terbaru `LIMIT 10` | — | **0,507 ms** — index scan + nested loop + `Memoize` | — |

Rencana query rekap ringkasan (dengan index):

```text
Aggregate (actual time=15.130..15.131 rows=1)
  ->  Sort (actual time=9.552..10.701 rows=9810)
        Sort Key: id_kendaraan
        ->  Index Scan using idx_trx_waktu_keluar on tb_transaksi t
              (actual time=0.181..5.728 rows=9810)
              Index Cond: ((waktu_keluar >= '2026-11-30 17:00:00+00')
                       AND (waktu_keluar < '2026-12-07 17:00:00+00'))
              Buffers: shared hit=136
Execution Time: 15.306 ms
```

Rencana query log (dengan index):

```text
Limit (actual time=0.157..0.163 rows=15)
  ->  Incremental Sort (actual time=0.156..0.159 rows=15)
        Sort Key: l.waktu_aktivitas DESC, l.id_log DESC
        Presorted Key: l.waktu_aktivitas
        ->  Nested Loop Left Join
              ->  Index Scan using idx_log_waktu on tb_log_aktivitas l
                    (actual time=0.034..0.039 rows=16)
                    Index Cond: ((waktu_aktivitas >= '2026-11-30 17:00:00+00')
                             AND (waktu_aktivitas < '2026-12-07 17:00:00+00'))
Execution Time: 0.217 ms
```

**Kesimpulan:** filter rentang memakai index parsial `idx_trx_waktu_keluar` dan `idx_log_waktu`; `ORDER BY … LIMIT` dapat berhenti lebih awal. Ini memenuhi kriteria “query rekap/log memakai index + `limit` pada list besar”.

> Catatan metodologi: angka di atas adalah satu kali eksekusi pada VPS kecil, bukan benchmark statistik. Tujuannya membuktikan **akses jalur index** dan **LIMIT**, bukan membandingkan perangkat keras.

---

## 5. Batasan yang belum diselesaikan

| # | Batasan | Dampak | Status |
|---|---|---|---|
| 1 | PGlite tidak dapat berjalan di cgroup agen OpenBot (RAM maks ±928 MB, proses OOM/exit 137) | Fallback PGlite tidak terverifikasi di host ini | **Lingkungan**, bukan bug kode. Semua tes autoritatif memakai PostgreSQL 16. Fallback tetap disediakan untuk mesin dengan RAM cukup |
| 2 | Belum ada rate limit login | Rawan brute force bila diekspos langsung | Rencana: reverse proxy/WAF atau rate limiter per IP+username |
| 3 | Belum ada uji browser end-to-end otomatis (Playwright) | Interaksi UI diverifikasi manual/HTTP, bukan klik nyata | Smoke test HTTP + build; E2E direncanakan |
| 4 | Belum ada notifikasi real-time | Dashboard perlu refresh untuk data terbaru | Di luar ruang lingkup UKK |
| 5 | Tarif progresif/malam dan pembayaran online | Tidak didukung | Di luar ruang lingkup |
| 6 | Reset kata sandi mandiri | Admin harus mengubah kata sandi | Di luar ruang lingkup |
| 7 | `terisi` dapat dikoreksi manual oleh admin | Bisa tidak konsisten bila salah input | Ada validasi `0 ≤ terisi ≤ kapasitas`; self-check mendeteksi selisih |

---

## 6. Rencana pengembangan

1. **Keamanan operasional:** rate limit login, audit log tamper-evident (append-only/hash chain), rotasi `AUTH_SECRET`, dan 2FA untuk admin.
2. **Kualitas:** Playwright E2E untuk alur petugas (masuk → keluar → cetak) dan owner (filter → ekspor), plus uji beban ringan.
3. **Operasional:** health check `/api/health`, metrik durasi query, backup terjadwal, dan panduan pemulihan.
4. **Fitur:** tarif progresif, tarif malam/weekend, reservasi, multi-cabang, dan integrasi gate/kamera LPR.
5. **UX:** pencarian server-side pada riwayat transaksi, ekspor rekap seluruh halaman (bukan hanya halaman aktif), dan mode gelap.
6. **PGlite:** uji ulang pada mesin ≥2 GB bebas; jika tetap tidak stabil, jadikan PostgreSQL satu-satunya target produksi dan PGlite hanya untuk demo.

---

## 7. Cara mereproduksi evaluasi

```bash
cd parkirin
npm install
cp .env.example .env          # isi DATABASE_URL + AUTH_SECRET

# Siapkan database aplikasi & uji (PostgreSQL)
sudo -u postgres psql -c "CREATE ROLE parkirin LOGIN PASSWORD 'parkirin';"
sudo -u postgres createdb -O parkirin parkirin
sudo -u postgres createdb -O parkirin parkirin_test
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/schema.sql
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/seed.sql

npm run check
npm run lint
npm run build
npm start                     # smoke test manual
```

Untuk mengulang `EXPLAIN`, buat database terpisah (jangan di database produksi), isi data besar, lalu jalankan query pada bagian 4.2 dengan `EXPLAIN (ANALYZE, BUFFERS)`.
