export type Role = "admin" | "petugas" | "owner";
export type JenisKendaraan = "motor" | "mobil" | "lainnya";
export type StatusTransaksi = "masuk" | "keluar";

export type SessionUser = {
  id: number;
  nama_lengkap: string;
  username: string;
  role: Role;
};

export type UserRow = SessionUser & { status_aktif: boolean };

export type TarifRow = {
  id_tarif: number;
  jenis_kendaraan: JenisKendaraan;
  tarif_per_jam: number;
};

export type AreaRow = {
  id_area: number;
  nama_area: string;
  kapasitas: number;
  terisi: number;
};

export type KendaraanRow = {
  id_kendaraan: number;
  plat_nomor: string;
  jenis_kendaraan: string;
  warna: string | null;
  pemilik: string | null;
  id_user: number | null;
};

export type TransaksiRow = {
  id_parkir: number;
  id_kendaraan: number;
  plat_nomor: string;
  jenis_kendaraan: string;
  pemilik: string | null;
  nama_area: string;
  waktu_masuk: string;
  waktu_keluar: string | null;
  tarif_per_jam: number;
  durasi_jam: number | null;
  biaya_total: number | null;
  status: StatusTransaksi;
  petugas: string;
  id_user: number;
};

export type StrukData = TransaksiRow & {
  warna: string | null;
  nama_petugas: string;
  dicetak_pada: string;
};

export type LogRow = {
  id_log: number;
  id_user: number | null;
  nama_lengkap: string | null;
  username: string | null;
  aktivitas: string;
  waktu_aktivitas: string;
};

export type Pagination = { page: number; limit: number; total: number; totalPages: number };

export type RekapKelompok = { periode: string; jumlah: number; pendapatan: number };

export type RekapData = {
  ringkasan: {
    jumlah_transaksi: number;
    total_pendapatan: number;
    rata_rata: number;
    kendaraan_unik: number;
  };
  kelompok: RekapKelompok[];
  transaksi: TransaksiRow[];
  pagination: Pagination;
  dari: string;
  sampai: string;
  group: "hari" | "bulan";
};
