import { AppError } from "./errors";

export function requestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || new URL(request.url).host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  // Ikuti skema permintaan sebenarnya; di balik reverse proxy gunakan
  // x-forwarded-proto agar Origin HTTPS tetap cocok.
  const proto = forwardedProto || new URL(request.url).protocol.replace(":", "") || "http";
  return `${proto}://${host}`;
}

/** Pertahanan CSRF dasar: mutasi harus berasal dari origin yang sama. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin || origin !== requestOrigin(request)) {
    throw new AppError(403, "INVALID_ORIGIN", "Permintaan harus berasal dari aplikasi ini.");
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new AppError(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
}

export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError(400, "INVALID_BODY", "Isi permintaan harus berupa objek JSON.");
  }
  return value as Record<string, unknown>;
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    return objectBody(await request.json());
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "INVALID_JSON", "Isi permintaan bukan JSON yang valid.");
  }
}

export function parseId(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 2_147_483_647) {
    throw new AppError(400, "INVALID_ID", "ID tidak valid.");
  }
  return n;
}

export function pageParams(searchParams: URLSearchParams, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(searchParams.get("limit") || defaultLimit) || defaultLimit));
  return { page: Math.floor(page), limit: Math.floor(limit), offset: (Math.floor(page) - 1) * Math.floor(limit) };
}
