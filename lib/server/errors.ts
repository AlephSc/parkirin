class AppErrorImpl extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * Kelas error disimpan di globalThis supaya identitas kelasnya tunggal.
 * Modul ini bisa dimuat dua kali (spesifier berbeda, mis. "./errors" dari
 * kode aplikasi dan "../lib/server/errors.ts" dari berkas test) sehingga
 * `error instanceof AppError` bisa bernilai false dan pemetaan kode status
 * di lapisan API gagal.
 */
const globalScope = globalThis as unknown as { __ukkRplAppError?: typeof AppErrorImpl };
export const AppError: typeof AppErrorImpl = globalScope.__ukkRplAppError ??= AppErrorImpl;
export type AppError = AppErrorImpl;

export function isPgError(error: unknown): error is { code: string; constraint?: string; detail?: string } {
  return !!error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string";
}

/** Terjemahkan pelanggaran constraint PostgreSQL menjadi pesan Indonesia yang aman. */
export function mapDbError(error: unknown): AppError | null {
  if (!isPgError(error)) return null;
  if (error.code === "23505") {
    if (error.constraint?.includes("username")) return new AppError(409, "DUPLIKAT", "Username sudah digunakan.");
    if (error.constraint?.includes("plat")) return new AppError(409, "DUPLIKAT", "Plat nomor sudah terdaftar.");
    if (error.constraint?.includes("nama_area")) return new AppError(409, "DUPLIKAT", "Nama area sudah digunakan.");
    if (error.constraint?.includes("jenis_kendaraan")) return new AppError(409, "DUPLIKAT", "Tarif untuk jenis kendaraan ini sudah ada.");
    if (error.constraint?.includes("trx_aktif")) return new AppError(409, "SUDAH_PARKIR", "Kendaraan ini masih tercatat di dalam area parkir.");
    return new AppError(409, "DUPLIKAT", "Data yang sama sudah ada.");
  }
  // 23503 = foreign key violation, 23001 = restrict violation (ON DELETE RESTRICT).
  if (error.code === "23503" || error.code === "23001") {
    return new AppError(409, "MASIH_DIPAKAI", "Data ini masih dipakai transaksi lain sehingga tidak dapat dihapus.");
  }
  if (error.code === "23514" || error.code === "23502") {
    return new AppError(400, "DATA_TIDAK_VALID", "Data tidak memenuhi aturan database. Periksa kembali isian Anda.");
  }
  return null;
}
