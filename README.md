# Parkirin

Aplikasi web pengelolaan parkir dengan **tiga peran: Admin, Petugas, dan Owner**. Dibuat untuk UKK RPL 2026 — Paket 2 (SPK P2-25/26), mengikuti spesifikasi “Aplikasi Parkir” dan standar arsitektur `AlephSc/pinjamin`.

Admin mengelola data induk dan membaca log; Petugas mencatat kendaraan masuk/keluar serta mencetak struk; Owner memantau pendapatan dan rekap per rentang tanggal.

## Fitur

| Peran | Fitur |
|---|---|
| **Admin** | Dashboard, CRUD user (aktif/nonaktif), tarif, area, kendaraan, log aktivitas dengan filter tanggal/pelaku/kata kunci |
| **Petugas** | Dashboard okupansi, transaksi kendaraan terdaftar/baru, proses keluar dengan biaya otomatis, struk siap cetak (`window.print()`), cetak ulang |
| **Owner** | Dashboard pendapatan bulan berjalan, rekap harian/bulanan/kustom, total & rata-rata, tren, rincian terpaginasi, ekspor CSV |

Aturan biaya: `durasi_jam = max(1, ceil((keluar − masuk) / 1 jam))`, `biaya_total = tarif_per_jam × durasi_jam`. Tarif disimpan sebagai snapshot saat kendaraan masuk.

## Stack

- **Next.js 16.4.6** App Router + **React 19.3.1** + **TypeScript 5.9.3**
- **PostgreSQL** melalui `pg` (produksi) atau **PGlite 0.5.16** tanpa server (lokal/test)
- **zod 4.6.7** untuk validasi, `lucide-react` untuk ikon
- CSS modular (tanpa Tailwind), desain responsif + CSS `@media print`
- Sesi **HttpOnly** bertanda tangan HMAC-SHA256, hash kata sandi **scrypt**

## Mulai cepat

```bash
npm install
cp .env.example .env
```

### Opsi A — PostgreSQL (disarankan)

```bash
sudo -u postgres psql -c "CREATE ROLE parkirin LOGIN PASSWORD 'parkirin';"
sudo -u postgres createdb -O parkirin parkirin

PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/schema.sql
PGPASSWORD=parkirin psql -h 127.0.0.1 -U parkirin -d parkirin -f db/seed.sql
```

`.env`:

```dotenv
DATABASE_URL=postgresql://parkirin:parkirin@127.0.0.1:5432/parkirin
AUTH_SECRET=<openssl rand -base64 48>
```

### Opsi B — PGlite (tanpa server)

Biarkan `DATABASE_URL` kosong. Saat request pertama, PGlite membuat database di `.data/pglite` lalu menjalankan `db/schema.sql` + `db/seed.sql` otomatis. PGlite membutuhkan RAM lebih besar; jika proses OOM, gunakan PostgreSQL.

### Jalankan

```bash
npm run dev      # http://localhost:3000
# atau
npm run build && npm start
```

## Akun demo

Angka dan akun berikut adalah **data contoh** dari `db/seed.sql`, bukan ketentuan soal.

| Peran | Username | Kata sandi |
|---|---|---|
| Admin | `admin` | `Admin#2026` |
| Petugas | `petugas` | `Petugas#2026` |
| Owner | `owner` | `Owner#2026` |

Ganti kata sandi sebelum produksi.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi Next.js |
| `npm start` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:self-check` | 12 pemeriksaan skema, seed, constraint, konsistensi okupansi |
| `npm run test` | 6 suite tes otomatis (70 pemeriksaan) |
| `npm run check` | Self-check + seluruh suite + `tsc --noEmit` |

Tes memakai `PARKIRIN_TEST_DATABASE_URL`, lalu `DATABASE_URL`, lalu PGlite in-memory. **Tes menghapus schema `public` pada database yang ditunjuk** — jangan arahkan ke database produksi. Contoh:

```bash
createdb -O parkirin parkirin_test
PARKIRIN_TEST_DATABASE_URL=postgresql://parkirin:parkirin@127.0.0.1:5432/parkirin_test npm run check
```

## Route

| Route | Akses |
|---|---|
| `/login`, `/` | publik / redirect sesuai peran |
| `/admin`, `/admin/users`, `/admin/tarif`, `/admin/area`, `/admin/kendaraan`, `/admin/log` | admin |
| `/petugas`, `/petugas/transaksi`, `/petugas/struk/[id]` | petugas |
| `/owner`, `/owner/rekap` | owner |

API JSON: `/api/auth/*`, `/api/users`, `/api/tarif`, `/api/area`, `/api/kendaraan`, `/api/transaksi`, `/api/transaksi/[id]/keluar`, `/api/transaksi/[id]/struk`, `/api/rekap`, `/api/log`.

## Keamanan

- Kata sandi: `scrypt` + salt acak, tidak pernah disimpan sebagai plaintext.
- Sesi: cookie `parkirin_session` HttpOnly, SameSite=Lax, 12 jam, HMAC-SHA256; `Secure` di produksi non-localhost. `AUTH_SECRET` minimal 32 karakter wajib di produksi.
- Otorisasi berlapis: `proxy.ts` → `RoleGuard` → `requireRole` di API → `assertActorRole` di service.
- Semua mutasi memeriksa Origin/`Sec-Fetch-Site`; query selalu berparameter.
- Header keamanan: CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy, COOP, HSTS di produksi.
- Akun nonaktif ditolak saat login dan sesi lamanya langsung tidak berlaku.

## Struktur proyek

```text
app/
  (workspace)/        # layout + halaman admin, petugas, owner
  api/                # route handler JSON
  components/         # AppShell, DataTable, CrudManager, StrukPrintView, dll.
  login/              # halaman & form login
  globals.css         # desain, responsif, CSS print
db/
  schema.sql          # 6 tabel + index + constraint (idempoten)
  seed.sql            # data contoh idempoten
  self-check.mjs      # verifikasi database
docs/                 # PRD, ERD, flowchart/pseudocode, manual, evaluasi
lib/
  server/             # auth, adapter DB, service, error, validasi
  format.ts, types.ts
tests/                # 7 suite .mjs
proxy.ts              # penjaga sesi/peran per prefiks route
```

## Dokumentasi

- [PRD](docs/PRD.md) — masalah, peran, user story, kriteria terima, asumsi.
- [ERD](docs/ERD.md) — diagram 6 tabel, kamus data, relasi, index.
- [Flowchart & Pseudocode](docs/FLOWCHART_PSEUDOCODE.md) — login, transaksi, cetak struk.
- [Manual](docs/MANUAL.md) — instalasi, akun, panduan per peran, troubleshooting.
- [Modul Program](docs/MODUL.md) — input, proses, output, serta daftar fungsi dan method tiap modul.
- [Evaluasi & Debugging](docs/EVALUASI_DEBUGGING.md) — bug/perbaikan, bukti tes, `EXPLAIN`, rencana.

## Batasan

- Tanpa pembayaran online, reservasi, multi-cabang, gate/kamera, atau tarif progresif.
- PGlite membutuhkan RAM memadai; PostgreSQL direkomendasikan untuk produksi.
- Belum ada rate limit login dan uji browser E2E otomatis (lihat rencana di dokumen evaluasi).

## Produksi (Vercel + Neon, auto-sync dari GitHub)

| Paket | URL produksi | Cadangan | Project Vercel | Database |
|---|---|---|---|---|
| parkirin | https://parkir.leptopia.web.id | https://parkirin-omega.vercel.app | `parkirin` | Neon PostgreSQL (project `ep-billowing-thunder-awyan0us`) |

- Repo: https://github.com/AlephSc/parkirin dengan project Vercel terhubung lewat Git integration, sehingga **setiap push ke `main` otomatis build & deploy**.
- Environment variable produksi: `DATABASE_URL` (Neon) dan `AUTH_SECRET` (minimal 32 karakter).
- DNS: CNAME `parkir` → `cname.vercel-dns.com` pada zona Cloudflare `leptopia.web.id`.
