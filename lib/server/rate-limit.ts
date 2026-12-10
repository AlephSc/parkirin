import { AppError } from "./errors";

/**
 * Rate limit login best-effort per instance.
 * Map disimpan di globalThis agar tetap satu saat modul dimuat ulang (dev/tsx).
 * Di deployment multi-instance (mis. serverless) batas ini tidak terbagi;
 * untuk skala besar gunakan penyimpanan bersama seperti Redis.
 */
type Entry = { count: number; resetAt: number };

const globalScope = globalThis as unknown as {
  __parkirinRateLimit?: Map<string, Entry>;
  __parkirinRateLimitIp?: Map<string, Entry>;
};
const store: Map<string, Entry> = (globalScope.__parkirinRateLimit ??= new Map());
const ipStore: Map<string, Entry> = (globalScope.__parkirinRateLimitIp ??= new Map());

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5; // per IP + identifier
const MAX_ATTEMPTS_PER_IP = 20; // per IP lintas identifier, penangkal credential stuffing
const MAX_ENTRIES = 10_000; // batas ukuran Map agar memori tidak tumbuh liar

function purge(map: Map<string, Entry>, clock: number): void {
  for (const [key, entry] of map) {
    if (entry.resetAt <= clock) map.delete(key);
  }
}

function evictIfFull(map: Map<string, Entry>): void {
  if (map.size <= MAX_ENTRIES) return;
  for (const key of map.keys()) {
    if (map.size <= MAX_ENTRIES) break;
    map.delete(key);
  }
}

/** Ambil hop paling kanan dari header berantai yang bisa berisi banyak IP. */
function rightmost(value: string | null): string {
  return value?.split(",").pop()?.trim() ?? "";
}

/**
 * IP klien dari header yang diset platform. Untuk X-Forwarded-For dipakai hop
 * paling kanan karena hop paling kiri bisa dipalsukan klien.
 */
export function clientIp(request: Request): string {
  const trusted =
    request.headers.get("x-vercel-forwarded-for") ||
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("true-client-ip") ||
    request.headers.get("x-real-ip");
  return rightmost(trusted) || rightmost(request.headers.get("x-forwarded-for")) || "local";
}

export function rateLimitKey(request: Request, identifier: string): string {
  return `${clientIp(request)}|${identifier.trim().toLowerCase()}`;
}

function ipFromKey(key: string): string {
  return key.split("|")[0] || "local";
}

function checkEntry(map: Map<string, Entry>, key: string, max: number, clock: number): void {
  const entry = map.get(key);
  if (!entry || entry.count < max) return;
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - clock) / 1000));
  throw new AppError(429, "TERLALU_BANYAK_PERCOBAAN", "Terlalu banyak percobaan. Coba lagi nanti.", {
    "Retry-After": String(retryAfter),
  });
}

/**
 * Tolak dengan 429 + Retry-After bila batas percobaan dalam jendela waktu
 * tercapai. `global` juga menegakkan batas per-IP lintas username (login).
 */
export function assertRateLimit(key: string, options: { global?: boolean } = {}): void {
  const clock = Date.now();
  purge(store, clock);
  checkEntry(store, key, MAX_ATTEMPTS, clock);
  if (options.global) {
    purge(ipStore, clock);
    checkEntry(ipStore, ipFromKey(key), MAX_ATTEMPTS_PER_IP, clock);
  }
}

function bump(map: Map<string, Entry>, key: string, clock: number): void {
  const entry = map.get(key);
  if (!entry || entry.resetAt <= clock) {
    map.set(key, { count: 1, resetAt: clock + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  evictIfFull(map);
}

/** Catat satu percobaan. Entri kedaluwarsa dibersihkan agar Map tidak tumbuh tanpa batas. */
export function recordAttempt(key: string, options: { global?: boolean } = {}): void {
  const clock = Date.now();
  purge(store, clock);
  bump(store, key, clock);
  if (options.global) {
    purge(ipStore, clock);
    bump(ipStore, ipFromKey(key), clock);
  }
}

export function clearAttempts(key: string): void {
  store.delete(key);
}
