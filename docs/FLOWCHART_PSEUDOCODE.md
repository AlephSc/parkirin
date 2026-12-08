# Flowchart & Pseudocode — Parkirin

Dokumen ini memenuhi kewajiban soal: diagram alur/pseudocode untuk **(a) login**, **(b) transaksi**, dan **(c) cetak struk**. Alur mengikuti implementasi nyata di `lib/server/auth.ts`, `lib/server/services/transaksi.ts`, dan `app/(workspace)/petugas/struk/[id]/page.tsx`.

## 1. Login

### 1.1 Flowchart

```mermaid
flowchart TD
    A([Buka /login]) --> B{Sudah punya sesi valid?}
    B -- Ya --> C[Redirect ke dashboard sesuai role]
    B -- Tidak --> D[Isi username & password]
    D --> E[POST /api/auth/login]
    E --> F{Origin & Sec-Fetch-Site sama?}
    F -- Tidak --> G[403 INVALID_ORIGIN]
    F -- Ya --> H[Validasi zod: wajib isi]
    H --> I[SELECT user by lower(username)]
    I --> J{User ada, aktif, role valid?}
    J -- Tidak --> K[401 pesan umum<br/>Username atau kata sandi salah]
    J -- Ya --> L{verifyPassword scrypt cocok?}
    L -- Tidak --> K
    L -- Ya --> M[Catat log Login sebagai role]
    M --> N[Buat token HMAC payload id+exp]
    N --> O[Set cookie HttpOnly SameSite=Lax 12 jam]
    O --> P[200 user{id,nama,role}]
    P --> Q[Redirect /admin | /petugas | /owner]
    G --> D
    K --> D
```

### 1.2 Pseudocode

```text
PROSEDUR Login(username, password)
  JIKA origin permintaan BUKAN origin aplikasi MAKA
    KEMBALIKAN error 403 INVALID_ORIGIN
  AKHIR JIKA

  data ← validasi(username wajib 1..50, password wajib 1..200)
  baris ← QUERY "select ... from tb_user where lower(username)=lower($1)"
  valid ← baris ADA
           DAN baris.status_aktif = true
           DAN baris.role ∈ {admin, petugas, owner}
           DAN verifyPassword(password, baris.password)

  JIKA BUKAN valid MAKA
    KEMBALIKAN error 401 "Username atau kata sandi salah."
  AKHIR JIKA

  user ← {id, nama_lengkap, username, role}
  CATAT_LOG(user.id, "Login sebagai " + user.role)   // kegagalan log tidak membatalkan login

  payload ← base64url(JSON{id: user.id, exp: now + 12 jam})
  token   ← payload + "." + HMAC_SHA256(payload, AUTH_SECRET)
  SET_COOKIE "parkirin_session" = token,
             HttpOnly, SameSite=Lax, Path=/, Max-Age=12 jam,
             Secure bila produksi dan host bukan localhost

  KEMBALIKAN 200 {user}
AKHIR PROSEDUR

FUNGSI VerifySession(token)
  JIKA token kosong / > 2048 karakter MAKA KEMBALIKAN null
  [payload, signature] ← split(token, ".")
  JIKA HMAC(payload) ≠ signature (perbandingan timing-safe) MAKA KEMBALIKAN null
  data ← parse(payload)
  JIKA data.exp ≤ now MAKA KEMBALIKAN null
  baris ← SELECT user WHERE id = data.id
  JIKA baris tidak ada ATAU status_aktif = false MAKA KEMBALIKAN null
  KEMBALIKAN baris
AKHIR FUNGSI

PROSEDUR Logout
  user ← VerifySession(cookie)
  HAPUS cookie (Max-Age=0)
  JIKA user ADA MAKA CATAT_LOG(user.id, "Logout " + user.username)
  KEMBALIKAN 200 {ok: true}
AKHIR PROSEDUR
```

## 2. Transaksi parkir

### 2.1 Flowchart kendaraan masuk

```mermaid
flowchart TD
    A([Petugas buka /petugas/transaksi]) --> B{Pilih mode}
    B -- Terdaftar --> C[Pilih area + kendaraan]
    B -- Baru --> D[Isi area + plat + jenis + warna/pemilik]
    C --> E[POST /api/transaksi]
    D --> E
    E --> F{Sesi petugas?}
    F -- Tidak --> G[401 / 403]
    F -- Ya --> H[Validasi zod + origin]
    H --> I[BEGIN transaction]
    I --> J["SELECT area ... FOR UPDATE"]
    J --> K{Area ada & terisi < kapasitas?}
    K -- Tidak --> L[ROLLBACK<br/>404 / 409 AREA_PENUH]
    K -- Ya --> M{Kendaraan terdaftar?}
    M -- Ya --> N[Ambil kendaraan]
    M -- Tidak --> O[INSERT kendaraan baru]
    N --> P{Sudah punya transaksi aktif?}
    O --> P
    P -- Ya --> Q[ROLLBACK 409 SUDAH_PARKIR]
    P -- Tidak --> R[Tarif jenis kendaraan ada?]
    R -- Tidak --> S[ROLLBACK 409 TARIF_BELUM_ADA]
    R -- Ya --> T[INSERT transaksi status masuk<br/>waktu_masuk = now]
    T --> U["UPDATE area terisi = terisi + 1<br/>WHERE terisi < kapasitas"]
    U --> V{Update berhasil?}
    V -- Tidak --> W[ROLLBACK 409 AREA_PENUH]
    V -- Ya --> X[Catat log transaksi masuk]
    X --> Y[COMMIT]
    Y --> Z[201 id_parkir, plat, area, waktu]
    G --> AA([Tampilkan pesan])
    L --> AA
    Q --> AA
    S --> AA
    W --> AA
```

### 2.2 Flowchart kendaraan keluar

```mermaid
flowchart TD
    A([Klik Keluar pada transaksi aktif]) --> B[Dialog konfirmasi]
    B -- Batal --> A
    B -- Ya --> C[POST /api/transaksi/:id/keluar]
    C --> D{Sesi petugas?}
    D -- Tidak --> E[401 / 403]
    D -- Ya --> F[BEGIN transaction]
    F --> G["SELECT transaksi ... FOR UPDATE"]
    G --> H{Transaksi ada?}
    H -- Tidak --> I[ROLLBACK 404]
    H -- Ya --> J{status = masuk?}
    J -- Tidak --> K[ROLLBACK 409 SUDAH_KELUAR]
    J -- Ya --> L[Hitung selisih waktu]
    L --> M{keluar ≥ masuk?}
    M -- Tidak --> N[ROLLBACK 400 WAKTU_TIDAK_VALID]
    M -- Ya --> O["durasi = max(1, ceil(selisih / 1 jam))<br/>biaya = tarif × durasi"]
    O --> P["UPDATE transaksi SET keluar, durasi, biaya, status='keluar'<br/>WHERE id=? AND status='masuk'"]
    P --> Q{Ada baris terupdate?}
    Q -- Tidak --> K
    Q -- Ya --> R["UPDATE area SET terisi = terisi - 1<br/>WHERE id_area=? AND terisi > 0"]
    R --> S{Berhasil?}
    S -- Tidak --> T[ROLLBACK 409 DATA_AREA_TIDAK_KONSISTEN]
    S -- Ya --> U[Catat log transaksi keluar]
    U --> V[COMMIT]
    V --> W[Redirect ke /petugas/struk/:id]
    E --> X([Tampilkan pesan])
    I --> X
    K --> X
    N --> X
    T --> X
```

### 2.3 Pseudocode masuk

```text
PROSEDUR CatatMasuk(aktor, input)
  PASTIKAN aktor.role = "petugas" ELSE 403
  data ← validasi input:
         id_area wajib > 0
         SALAH SATU: id_kendaraan > 0 ATAU (plat_nomor dan jenis_kendaraan)
         plat_nomor 3..15, hanya A-Z 0-9 spasi

  MULAI TRANSAKSI
    area ← SELECT * FROM tb_area_parkir WHERE id_area=$1 FOR UPDATE
    JIKA area tidak ada MAKA BATALKAN 404
    JIKA area.terisi >= area.kapasitas MAKA BATALKAN 409 AREA_PENUH

    JIKA data.id_kendaraan ADA MAKA
      kendaraan ← SELECT ... WHERE id_kendaraan=$1
      JIKA tidak ada MAKA BATALKAN 404
    LAINNYA
      plat ← uppercase(rapikan_spasi(data.plat_nomor))
      JIKA plat sudah terdaftar MAKA BATALKAN 409 PLAT_SUDAH_ADA
      kendaraan ← INSERT INTO tb_kendaraan (... id_user=aktor.id) RETURNING ...
    AKHIR JIKA

    JIKA EXISTS transaksi WHERE id_kendaraan=kendaraan.id AND status='masuk' MAKA
      BATALKAN 409 SUDAH_PARKIR
    AKHIR JIKA

    tarif ← SELECT id_tarif WHERE jenis_kendaraan=kendaraan.jenis_kendaraan
    JIKA tarif tidak ada MAKA BATALKAN 409 TARIF_BELUM_ADA

    trx ← INSERT INTO tb_transaksi
             (id_kendaraan, waktu_masuk=now(), id_tarif, status='masuk',
              id_user=aktor.id, id_area=data.id_area)
           RETURNING id_parkir, waktu_masuk

    hasil ← UPDATE tb_area_parkir
             SET terisi = terisi + 1
             WHERE id_area=data.id_area AND terisi < kapasitas
             RETURNING terisi
    JIKA hasil kosong MAKA BATALKAN 409 AREA_PENUH

    CATAT_LOG(aktor.id, "Transaksi masuk " + plat + " di " + area.nama_area)
  COMMIT

  KEMBALIKAN 201 {id_parkir, plat_nomor, nama_area, waktu_masuk}
AKHIR PROSEDUR
```

### 2.4 Pseudocode keluar & perhitungan biaya

```text
FUNGSI HitungBiaya(waktuMasuk, waktuKeluar, tarifPerJam)
  selisih ← waktuKeluar - waktuMasuk
  JIKA selisih < 0 MAKA error 400 WAKTU_TIDAK_VALID
  durasi ← MAKSIMUM(1, CEILING(selisih / 3.600.000 ms))
  KEMBALIKAN {durasi, biaya: tarifPerJam × durasi}
AKHIR FUNGSI

PROSEDUR CatatKeluar(aktor, idParkir, waktuKeluar = now())
  PASTIKAN aktor.role = "petugas" ELSE 403
  MULAI TRANSAKSI
    trx ← SELECT t.*, tr.tarif_per_jam, k.plat_nomor
           FROM tb_transaksi t
           JOIN tb_tarif tr ON ...
           JOIN tb_kendaraan k ON ...
           WHERE t.id_parkir=$1
           FOR UPDATE OF t
    JIKA trx tidak ada MAKA BATALKAN 404
    JIKA trx.status ≠ 'masuk' MAKA BATALKAN 409 SUDAH_KELUAR

    {durasi, biaya} ← HitungBiaya(trx.waktu_masuk, waktuKeluar, trx.tarif_per_jam)

    hasil ← UPDATE tb_transaksi
             SET waktu_keluar=$1, durasi_jam=$2, biaya_total=$3, status='keluar'
             WHERE id_parkir=$4 AND status='masuk'
             RETURNING id_parkir
    JIKA hasil kosong MAKA BATALKAN 409 SUDAH_KELUAR   // kalah balapan

    area ← UPDATE tb_area_parkir
            SET terisi = terisi - 1
            WHERE id_area=trx.id_area AND terisi > 0
            RETURNING terisi
    JIKA area kosong MAKA BATALKAN 409 DATA_AREA_TIDAK_KONSISTEN

    CATAT_LOG(aktor.id, "Transaksi keluar " + trx.plat_nomor + " selama " + durasi + " jam")
  COMMIT
  KEMBALIKAN {id_parkir, plat_nomor, durasi_jam, tarif_per_jam, biaya_total, waktu_keluar}
AKHIR PROSEDUR
```

> Catatan integritas: `uq_trx_aktif_kendaraan` (unique parsial `id_kendaraan WHERE status='masuk'`) menjadi pengaman terakhir bila dua permintaan masuk lolos pengecekan aplikasi.

## 3. Cetak struk

### 3.1 Flowchart

```mermaid
flowchart TD
    A([Transaksi keluar berhasil]) --> B[Redirect /petugas/struk/:id]
    B --> C{Sesi petugas valid?}
    C -- Tidak --> D[Redirect /login]
    C -- Ya --> E{id angka > 0?}
    E -- Tidak --> F[404 halaman]
    E -- Ya --> G[getStruk: SELECT join kendaraan, area, tarif, user]
    G --> H{Transaksi ada?}
    H -- Tidak --> F
    H -- Ya --> I{status = keluar?}
    I -- Tidak --> J[Tampilkan pesan belum keluar]
    I -- Ya --> K[Map data + dicetak_pada = now]
    K --> L[Render StrukPrintView]
    L --> M[Klik Cetak struk]
    M --> N[window.print()]
    N --> O[@media print: sembunyikan rail, topbar, toolbar]
    O --> P([Cetak / simpan PDF browser])
```

### 3.2 Pseudocode

```text
PROSEDUR HalamanStruk(id)
  aktor ← WajibSesi()
  JIKA aktor.role ≠ "petugas" MAKA redirect dashboard
  JIKA id bukan bilangan bulat > 0 MAKA 404

  COBA
    struk ← AmbilStruk(aktor, id)
  TANGKAP error
    JIKA error.status = 404 MAKA 404
    TAMPILKAN panel "Struk belum tersedia" + pesan error
  SELESAI

  RENDER StrukPrintView(struk)
AKHIR PROSEDUR

FUNGSI AmbilStruk(aktor, id)
  PASTIKAN aktor.role = "petugas" ELSE 403
  baris ← SELECT t.*, k.plat_nomor, k.jenis_kendaraan, k.pemilik, k.warna,
                  a.nama_area, tr.tarif_per_jam, u.nama_lengkap AS petugas
           FROM tb_transaksi t
           JOIN tb_kendaraan k ON ...
           JOIN tb_area_parkir a ON ...
           JOIN tb_tarif tr ON ...
           JOIN tb_user u ON ...
           WHERE t.id_parkir=$1
  JIKA baris tidak ada MAKA 404
  JIKA baris.status ≠ 'keluar' MAKA 409 BELUM_KELUAR

  KEMBALIKAN {
    id_parkir, plat_nomor, jenis_kendaraan, pemilik, warna, nama_area,
    waktu_masuk, waktu_keluar, tarif_per_jam, durasi_jam, biaya_total,
    nama_petugas: baris.petugas,
    dicetak_pada: now()
  }
AKHIR FUNGSI

PROSEDUR Cetak
  PANGGIL window.print()
  // CSS @media print:
  //   .rail, .topbar, .no-print { display: none }
  //   .receipt { box-shadow: none; border: 1px solid #999; }
AKHIR PROSEDUR
```

## 4. Alur pendukung

### 4.1 Otorisasi halaman

```text
PROSEDUR AksesHalaman(path, sesi)
  JIKA path diawali /admin ATAU /petugas ATAU /owner MAKA
    JIKA sesi tidak ada MAKA redirect /login
    rolePath ← segmen pertama path
    JIKA sesi.role ≠ rolePath MAKA redirect dashboard(sesi.role)
  AKHIR JIKA
  LAYANI halaman
AKHIR PROSEDUR
```

Diterapkan dua kali: `proxy.ts` (sebelum render) dan `RoleGuard` server component (setelah sesi dibaca ulang dari DB). Endpoint API memakai `requireRole`, service memakai `assertActorRole`.

### 4.2 Rekap owner

```text
PROSEDUR Rekap(aktor, dari, sampai, group, page, limit)
  PASTIKAN aktor.role = "owner" ELSE 403
  validasi tanggal YYYY-MM-DD dan dari ≤ sampai
  group ← group eksplisit ATAU ("bulan" bila rentang > 62 hari, selain itu "hari")

  batas ← [
    (dari::date)::timestamp AT TIME ZONE 'Asia/Jakarta',
    ((sampai::date + 1)::timestamp) AT TIME ZONE 'Asia/Jakarta'
  ]
  WHERE status='keluar' AND waktu_keluar >= batas[0] AND waktu_keluar < batas[1]

  ringkasan ← COUNT, SUM(biaya_total), AVG(biaya_total), COUNT(DISTINCT id_kendaraan)
  kelompok  ← GROUP BY hari/bulan, ORDER BY periode
  detail    ← SELECT join ... ORDER BY waktu_keluar DESC LIMIT limit OFFSET (page-1)×limit
  KEMBALIKAN {ringkasan, kelompok, transaksi, pagination, dari, sampai, group}
AKHIR PROSEDUR
```
