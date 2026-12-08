import { z } from "zod";
import { AppError } from "./errors";

export function parseInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new AppError(400, "VALIDASI", first?.message || "Data yang dikirim tidak valid.");
  }
  return result.data;
}

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Tanggal tidak valid.");

export const ROLE_VALUES = ["admin", "petugas", "owner"] as const;
export const JENIS_VALUES = ["motor", "mobil", "lainnya"] as const;
