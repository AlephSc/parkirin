import { AppError } from "./errors";

export { AppError };
export { requestOrigin, assertSameOrigin, readJson, parseId, pageParams } from "./request";

export function jsonError(error: unknown): Response {
  const known = error instanceof AppError ? error : null;
  if (!known) console.error("API request gagal", error);
  return Response.json(
    {
      error: {
        code: known?.code ?? "INTERNAL_ERROR",
        message: known?.message ?? "Terjadi kesalahan pada server.",
      },
    },
    {
      status: known?.status ?? 500,
      headers: { "Cache-Control": "no-store", ...(known?.headers ?? {}) },
    },
  );
}

/** Bungkus handler API: hasil JSON, error yang dikenal dipetakan, sisanya 500. */
export async function route<T>(work: () => Promise<T>, status = 200): Promise<Response> {
  try {
    const result = await work();
    if (result instanceof Response) return result;
    return Response.json(result, { status, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
