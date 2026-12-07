# Dokumentasi Modul Program — Parkirin

Dokumen ini memenuhi ketentuan **Langkah 5 soal UKK RPL Paket 2**: dokumentasi terpisah untuk setiap modul aplikasi berisi **Input**, **Proses**, **Output**, serta daftar **fungsi, prosedur, dan method** yang digunakan.

---

## Ringkasan Arsitektur Modul

| Kelompok | Lokasi | Tanggung Jawab |
|---|---|---|
| Autentikasi & Sesi | `lib/server/auth.ts`, `app/api/auth/*`, `proxy.ts` | Login/logout, hash scrypt, verifikasi cookie HMAC HttpOnly, penjagaan route |
| Manajemen User | `lib/server/services/users.ts`, `app/api/users/*` | CRUD user, aktif/nonaktif akun, larangan hapus akun sendiri / bertransaksi |
| Manajemen Tarif | `lib/server/services/tarif.ts`, `app/api/tarif/*` | CRUD tarif per jenis kendaraan |
| Manajemen Area Parkir | `lib/server/services/area.ts`, `app/api/area/*` | CRUD area, validasi `terisi <= kapasitas` |
| Manajemen Kendaraan | `lib/server/services/kendaraan.ts`, `app/api/kendaraan/*` | CRUD kendaraan, normalisasi plat nomor |
| Transaksi & Struk | `lib/server/services/transaksi.ts`, `transaksi-mapper.ts`, `app/api/transaksi/*` | Kendaraan masuk/keluar atomik, perhitungan durasi & biaya, cetak struk |
| Rekap Owner | `lib/server/services/rekap.ts`, `app/api/rekap/route.ts` | Rekap pendapatan rentang waktu, pengelompokan harian/bulanan, rincian paginasi |
| Log Aktivitas | `lib/server/services/log.ts`, `lib/server/activity.ts`, `app/api/log/route.ts` | Pencatatan audit trail dan filter waktu/pelaku/kata kunci |
| Dashboard Ringkasan | `lib/server/services/dashboard.ts` | Agregasi KPI per peran (Admin, Petugas, Owner) |
| Utilitas Server & DB | `lib/server/db/*`, `validate.ts`, `errors.ts`, `request.ts`, `http.ts` | Pool PG / PGlite, Zod validator, pemetaan error DB, CSRF origin, pembungkus HTTP |
| Utilitas Format & UI | `lib/format.ts`, `app/components/*` | Pemformatan Rupiah/tanggal Jakarta, tabel, dialog konfirmasi, CRUD, cetak |

---

## 1. Modul Autentikasi & Sesi (`auth`)

- **Berkas:** `lib/server/auth.ts`, `proxy.ts`, `app/api/auth/{login,logout,me}/route.ts`, `app/login/{page.tsx,LoginForm.tsx}`
- **Input:** `username` (3–50 char), `password` (minimal 1 char saat login), header `Cookie` (`parkirin_session`).
- **Proses:**
  1. Validasi bentuk input dan cek akun aktif di `tb_user`.
  2. Verifikasi kata sandi dengan `scryptSync` + `timingSafeEqual` (menyamakan panjang digest dari hash).
  3. Terbitkan token `<base64url(payload)>.<hmac_sha256>` berumur 12 jam, tulis ke cookie `HttpOnly; SameSite=Lax` (`Secure` di produksi non-localhost).
  4. Catat aktivitas login ke `tb_log_aktivitas`.
  5. Pada tiap permintaan terproteksi (`proxy.ts`, `RoleGuard`, `requireRole`), baca ulang status aktif user dari database sehingga akun nonaktif langsung kehilangan sesi.
- **Output:** Objek `SessionUser` (`id`, `nama_lengkap`, `username`, `role`), cookie sesi atau `clearSessionCookie`, redirect ke dashboard peran (`/admin`, `/petugas`, `/owner`) atau HTTP `401`/`403`.
- **Daftar Fungsi / Prosedur / Method:**
  - `hashPassword(password, salt?)` — menghasilkan hash `scrypt$<salt16>$<digest64>` (88 karakter).
  - `verifyPassword(password, encoded)` — memverifikasi password secara constant-time.
  - `issueSessionToken(user)` — menandatangani token sesi HMAC-SHA256.
  - `readSessionToken(token)` — memvalidasi tanda tangan dan masa berlaku token.
  - `sessionUserForToken(token)` — memverifikasi token + membaca ulang status aktif di DB.
  - `getSessionUser()` / `getSessionUserFromRequest(request)` — mengambil sesi aktif dari cookie.
  - `requireRole(...roles)` / `assertActorRole(actor, ...roles)` — penegakan RBAC server-side.
  - `signIn(username, password)` — proses masuk penuh dan pencatatan log.
  - `sessionCookie(token, request?)` / `clearSessionCookie(request?)` — pembentuk konfigurasi cookie aman.
  - `dashboardFor(role)` — memetakan peran ke rute awal masing-masing.
  - `proxy(request)` (`proxy.ts`) — middleware/proxy penjaga rute per prefiks peran.

---

## 2. Modul Manajemen User (`users`)

- **Berkas:** `lib/server/services/users.ts`, `app/api/users/{route.ts,[id]/route.ts}`, `app/(workspace)/admin/users/{page.tsx,UsersManager.tsx}`
- **Input:** `nama_lengkap`, `username`, `password`, `role` (`admin` | `petugas` | `owner`), `status_aktif` (`boolean`), `id` user untuk ubah/hapus.
- **Proses:**
  1. Pastikan aktor berwenang (`admin`).
  2. Validasi payload via `userCreateSchema` / `userUpdateSchema` (normalisasi `username` huruf kecil).
  3. Hash kata sandi baru dengan `hashPassword`.
  4. Tolak penonaktifan atau penghapusan akun sendiri (`AKUN_SENDIRI`).
  5. Jalankan `INSERT`/`UPDATE`/`DELETE` dalam transaksi bersama `catatAktivitas`. Tangkap pelanggaran FK (`23503`) menjadi `409 MASIH_DIPAKAI`.
- **Output:** Daftar atau satu objek `UserRow` (tanpa field `password`), atau status sukses penghapusan (`204`/`200`).
- **Daftar Fungsi:**
  - `listUsers(actor)` — mengembalikan seluruh akun terurut.
  - `createUser(actor, input)` — membuat akun baru + mencatat log.
  - `updateUser(actor, id, input)` — memperbarui profil/peran/status/password + mencatat log.
  - `deleteUser(actor, id)` — menghapus user tanpa riwayat transaksi atau melempar `409 MASIH_DIPAKAI`.

---

## 3. Modul Manajemen Tarif (`tarif`)

- **Berkas:** `lib/server/services/tarif.ts`, `app/api/tarif/{route.ts,[id]/route.ts}`, `app/(workspace)/admin/tarif/{page.tsx,TarifManager.tsx}`
- **Input:** `jenis_kendaraan` (`motor` | `mobil` | `lainnya`), `tarif_per_jam` (bilangan bulat `>= 0`), `id` tarif.
- **Proses:**
  1. Validasi aktor `admin` dan schema Zod.
  2. Simpan perubahan tarif ke `tb_tarif` (unik per `jenis_kendaraan`).
  3. Catat aksi ke `tb_log_aktivitas`; lindungi tarif yang pernah dipakai transaksi via FK `RESTRICT` (`MASIH_DIPAKAI`).
- **Output:** Array atau objek `TarifRow`.
- **Daftar Fungsi:**
  - `listTarif(actor)` — membaca semua tarif.
  - `createTarif(actor, input)` — menambah tarif jenis kendaraan baru.
  - `updateTarif(actor, id, input)` — mengubah tarif (tidak mengubah biaya transaksi lama karena snapshot `id_tarif`).
  - `deleteTarif(actor, id)` — menghapus tarif belum terpakai.

---

## 4. Modul Manajemen Area Parkir (`area`)

- **Berkas:** `lib/server/services/area.ts`, `app/api/area/{route.ts,[id]/route.ts}`, `app/(workspace)/admin/area/{page.tsx,AreaManager.tsx}`
- **Input:** `nama_area` (1–50 char), `kapasitas` (`>= 1`), `terisi` (`>= 0`, `<= kapasitas`), `id` area.
- **Proses:**
  1. Validasi aktor `admin` (kecuali `listAreaPublik` untuk tampilan petugas terautentikasi) dan cek `terisi <= kapasitas`.
  2. Simpan ke `tb_area_parkir` dalam transaksi + `catatAktivitas`.
  3. Tangkap duplikat nama (`409`) atau relasi transaksi (`409 MASIH_DIPAKAI`).
- **Output:** Array atau objek `AreaRow` beserta sisa kapasitas.
- **Daftar Fungsi:**
  - `listArea(actor)` — daftar area untuk halaman admin.
  - `listAreaPublik()` — daftar area ringkas untuk form transaksi/dashboard petugas.
  - `createArea(actor, input)` — membuat area baru.
  - `updateArea(actor, id, input)` — memperbarui nama/kapasitas/koreksi terisi.
  - `deleteArea(actor, id)` — menghapus area yang belum pernah dipakai transaksi.

---

## 5. Modul Manajemen Kendaraan (`kendaraan`)

- **Berkas:** `lib/server/services/kendaraan.ts`, `app/api/kendaraan/{route.ts,[id]/route.ts}`, `app/(workspace)/admin/kendaraan/{page.tsx,KendaraanManager.tsx}`
- **Input:** `plat_nomor` (3–15 char alfanumerik/spasi), `jenis_kendaraan`, `warna` (opsional), `pemilik` (opsional), `limit` (default 500).
- **Proses:**
  1. Pastikan aktor `admin`.
  2. Normalisasi `plat_nomor` menjadi huruf besar dengan spasi tunggal.
  3. Simpan/ubah/hapus di `tb_kendaraan` disertai `catatAktivitas`.
- **Output:** Array atau objek `KendaraanRow` (beserta flag `sedang_parkir` pada `listKendaraanUntukPetugas`).
- **Daftar Fungsi:**
  - `listKendaraan(actor, limit = 500)` — daftar kendaraan terurut untuk admin.
  - `listKendaraanUntukPetugas(limit = 500)` — daftar kendaraan + status sedang parkir untuk form petugas.
  - `createKendaraan(actor, input)` — mendaftarkan kendaraan baru.
  - `updateKendaraan(actor, id, input)` — memperbarui data kendaraan.
  - `deleteKendaraan(actor, id)` — menghapus kendaraan tanpa riwayat transaksi.

---

## 6. Modul Transaksi Parkir & Struk (`transaksi`, `struk`)

- **Berkas:** `lib/server/services/transaksi.ts`, `lib/server/services/transaksi-mapper.ts`, `app/api/transaksi/{route.ts,[id]/keluar/route.ts,[id]/struk/route.ts}`, `app/(workspace)/petugas/{transaksi/*,struk/[id]/*}`, `app/components/StrukPrintView.tsx`
- **Input:**
  - Masuk: `id_area`, dan `id_kendaraan` ATAU data kendaraan baru (`plat_nomor`, `jenis_kendaraan`, `warna`, `pemilik`).
  - Keluar / Struk: `id_parkir`, opsional `waktuKeluar` (untuk uji).
- **Proses:**
  1. **Masuk (`createMasuk`):** Kunci baris area dengan `SELECT ... FOR UPDATE`; tolak jika `terisi >= kapasitas`; pakai kendaraan terdaftar atau buat baru; tolak jika kendaraan sudah berstatus `masuk` (diperkuat unique partial index `uq_trx_aktif_kendaraan`); ambil snapshot `id_tarif` sesuai `jenis_kendaraan`; insert `tb_transaksi`; increment `tb_area_parkir.terisi` secara kondisional (`WHERE terisi < kapasitas`); catat log.
  2. **Keluar (`createKeluar`):** Kunci baris transaksi `FOR UPDATE OF t`; pastikan status masih `'masuk'`; hitung durasi `max(1, ceil(selisihMs / 3600000))` dan `biaya_total = tarif_per_jam * durasi_jam`; update status ke `'keluar'` dengan syarat `WHERE status = 'masuk'`; decrement `terisi`; catat log.
  3. **Struk (`getStruk`):** Khusus `petugas`; ambil detail transaksi lengkap dan pastikan `status === 'keluar'`.
- **Output:** `HasilMasuk`, `HasilKeluar`, `DaftarTransaksi` terpaginasi, atau `StrukData` siap cetak (`window.print()`).
- **Daftar Fungsi:**
  - `createMasuk(actor, input)` — memproses kendaraan masuk secara atomik.
  - `hitungBiaya(waktuMasuk, waktuKeluar, tarifPerJam)` — menghitung `durasi_jam` dan `biaya_total`.
  - `createKeluar(actor, id, waktuKeluar?)` — memproses kendaraan keluar dan membebaskan slot area.
  - `getStruk(actor, id)` — mengambil data struk parkir untuk transaksi selesai.
  - `listTransaksiPetugas(actor, options)` — daftar transaksi terpaginasi dengan filter status.
  - `listTransaksiTerbaru(limit)` / `getTransaksiRingkas(id)` — ringkasan baca untuk dashboard.
  - `isoTimestamp(value)` / `mapTransaksi(row)` (`transaksi-mapper.ts`) — pemeta baris DB menjadi `TransaksiRow`.

---

## 7. Modul Rekap Transaksi Owner (`rekap`)

- **Berkas:** `lib/server/services/rekap.ts`, `app/api/rekap/route.ts`, `app/(workspace)/owner/rekap/{page.tsx,RekapPanel.tsx}`
- **Input:** `dari` (`YYYY-MM-DD`, default awal bulan Jakarta), `sampai` (`YYYY-MM-DD`, default hari ini Jakarta), `group` (`hari` | `bulan`), `page`, `limit`.
- **Proses:**
  1. Validasi aktor `owner`, validasi tanggal kalender (`dateString`), serta pastikan `dari <= sampai`.
  2. Konversi batas tanggal ke zona waktu `Asia/Jakarta`.
  3. Hitung agregasi ringkasan (`jumlah_transaksi`, `total_pendapatan`, `rata_rata`, `kendaraan_unik`), kelompok per periode (`hari`/`bulan`), dan ambil rincian transaksi terpaginasi (`LIMIT/OFFSET`).
  4. Di klien (`RekapPanel`), dukung ekspor CSV halaman aktif dengan pengaman formula injection (`csvCell`).
- **Output:** Objek `RekapData` (`ringkasan`, `kelompok`, `transaksi`, `pagination`, `dari`, `sampai`, `group`).
- **Daftar Fungsi:**
  - `getRekap(actor, input)` — menyusun data rekap lengkap per rentang tanggal.

---

## 8. Modul Log Aktivitas (`log`)

- **Berkas:** `lib/server/services/log.ts`, `lib/server/activity.ts`, `app/api/log/route.ts`, `app/(workspace)/admin/log/{page.tsx,LogPanel.tsx}`
- **Input:** `dari`, `sampai` (`YYYY-MM-DD`, default 7 hari terakhir Jakarta), `id_user` (atau alias query `idUser`), `q` (kata kunci aksi), `page`, `limit`.
- **Proses:**
  1. Validasi aktor `admin`, tanggal kalender `dateString`, dan rentang `dari <= sampai`.
  2. Filter `tb_log_aktivitas` berdasar rentang waktu `Asia/Jakarta`, pelaku (`id_user`), dan pola teks (`ILIKE`) menggunakan query berparameter + `LEFT JOIN tb_user` (tetap tampil walau user sudah dihapus).
  3. Semua mutasi di seluruh aplikasi menulis entri via `catatAktivitas` di dalam transaksi DB yang sama.
- **Output:** Objek `HasilLog` (`items: LogRow[]`, `pagination`).
- **Daftar Fungsi:**
  - `catatAktivitas(executor, idUser, aktivitas)` — menulis baris audit (dipotong aman maksimal 100 karakter).
  - `listLog(actor, input)` — mengambil log aktivitas terfilter dan terpaginasi.

---

## 9. Modul Dashboard Ringkasan (`dashboard`)

- **Berkas:** `lib/server/services/dashboard.ts`, `app/(workspace)/{admin,petugas,owner}/page.tsx`
- **Input:** Tanggal aktif `Asia/Jakarta` (`todayJakarta()`).
- **Proses:** Menghitung batas hari ini (`rangeHariIni`) dan batas bulan berjalan (`rangeBulanUntuk` dengan aritmetika tahun/bulan `+07:00` agar akurat di seluruh tanggal akhir bulan), lalu mengeksekusi query agregasi tunggal per peran.
- **Output:** `RingkasanAdmin`, `RingkasanPetugas`, atau `RingkasanOwner`.
- **Daftar Fungsi:**
  - `rangeBulanUntuk(ym)` — menghitung awal dan akhir bulan (`[start, end)`) dalam `+07:00`.
  - `getRingkasanAdmin()` — KPI kendaraan, transaksi hari ini, okupansi area, pendapatan hari ini, user aktif.
  - `getRingkasanPetugas()` — KPI kendaraan sedang parkir, okupansi area, selesai & pendapatan hari ini.
  - `getRingkasanOwner()` — KPI pendapatan bulan ini, jumlah transaksi, rata-rata biaya, kendaraan aktif & total.

---

## 10. Modul Infrastruktur Server, Validasi, Error & Format

- **Berkas:** `lib/server/db/{index.ts,pg.ts,pglite.ts,types.ts}`, `lib/server/{validate.ts,errors.ts,request.ts,http.ts}`, `lib/format.ts`
- **Input:** String SQL + parameter, payload JSON mentah, objek `Request`, error runtime/PostgreSQL, nilai angka/tanggal.
- **Proses:** Memilih adapter `pg` (PostgreSQL/Neon) atau `@electric-sql/pglite` (lokal/test), membungkus transaksi (`BEGIN/COMMIT/ROLLBACK`), memvalidasi CSRF origin/Sec-Fetch-Site, memetakan kode error Postgres (`23505`, `23503`, `23514`, `22007`) ke `AppError` terstruktur, serta memformat angka/waktu `id-ID` (`Asia/Jakarta`).
- **Output:** `DbQueryResult<T>`, objek tervalidasi, `Response` JSON dengan status HTTP konsisten, dan string terformat.
- **Daftar Fungsi / Class / Method:**
  - `db/index.ts`: `query(text, values)`, `withTransaction(work)`, `setDatabaseForTests(db)`
  - `db/pg.ts` & `db/pglite.ts`: `createPgDatabase(connectionString)`, `createPgliteDatabase(client)`
  - `validate.ts`: `parseInput(schema, value)`, `dateString` (validasi kalender `YYYY-MM-DD`), `ROLE_VALUES`, `JENIS_VALUES`
  - `errors.ts`: `AppError` (class), `isPgError(error)`, `mapDbError(error)`
  - `request.ts`: `requestOrigin(request)`, `assertSameOrigin(request)`, `objectBody(value)`, `readJson(request)`, `parseId(value)`, `pageParams(searchParams, defaultLimit, maxLimit)`
  - `http.ts`: `jsonError(error)`, `route(work, status)`
  - `lib/format.ts`: `formatRupiah`, `formatNumber`, `formatDateTime`, `formatDate`, `formatDateShort`, `formatTime`, `todayJakarta`, `monthStartJakarta`, `daysAgoJakarta`, `durasiLabel`
