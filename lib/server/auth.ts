import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role, SessionUser } from "@/lib/types";
import { query } from "./db";
import { AppError } from "./errors";
import { requestOrigin } from "./request";

export const SESSION_COOKIE = "parkirin_session";
const MAX_AGE = 60 * 60 * 12; // 12 jam
const ROLES: Role[] = ["admin", "petugas", "owner"];
const DEV_SECRET = "parkirin-development-secret-jangan-dipakai-di-produksi-2026";

type Payload = { id: number; sv: number; exp: number };

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 32) return value;
  // Dev secret tidak pernah dipakai di produksi, termasuk meski flag diset.
  if (process.env.NODE_ENV !== "production") return DEV_SECRET;
  console.error("AUTH_SECRET belum dikonfigurasi atau kurang dari 32 karakter.");
  throw new AppError(500, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
}

function mac(body: string): string {
  return createHmac("sha256", secret()).update(body).digest("base64url");
}

/** Hash scrypt dengan salt acak; panjang total < 100 karakter agar muat kolom spec. */
export function hashPassword(password: string, salt = randomBytes(8).toString("hex")): string {
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyPassword(password: string, encoded: string): boolean {
  const [algorithm, salt, digest] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !digest || !/^[0-9a-f]{64}$/i.test(digest)) return false;
  const expected = Buffer.from(digest, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Hash dummy valid agar verifikasi scrypt tetap berjalan saat user tidak ada,
// menyamakan waktu respons login dan mencegah enumerasi username.
const DUMMY_PASSWORD_HASH = hashPassword("placeholder-timing", "00000000deadbeef");

export function issueSessionToken(user: SessionUser, sessionVersion = 0): string {
  const body = Buffer.from(
    JSON.stringify({ id: user.id, sv: sessionVersion, exp: Math.floor(Date.now() / 1000) + MAX_AGE }),
  ).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function readSessionToken(token?: string | null): Payload | null {
  if (!token || token.length > 2048) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra) return null;
  const expected = mac(body);
  if (signature.length !== expected.length) return null;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const value = JSON.parse(Buffer.from(body, "base64url").toString()) as Payload;
    if (!Number.isSafeInteger(value.id) || value.id <= 0) return null;
    if (!Number.isSafeInteger(value.sv) || value.sv < 0) return null;
    if (!Number.isSafeInteger(value.exp) || value.exp <= Math.floor(Date.now() / 1000)) return null;
    return value;
  } catch {
    return null;
  }
}

type UserDbRow = {
  id_user: number;
  nama_lengkap: string;
  username: string;
  role: Role;
  status_aktif: boolean;
  session_version: number;
};

function toSessionUser(row: UserDbRow): SessionUser {
  return {
    id: Number(row.id_user),
    nama_lengkap: row.nama_lengkap,
    username: row.username,
    role: row.role,
  };
}

/** Verifikasi token lalu baca ulang user; akun nonaktif langsung kehilangan sesi. */
export async function sessionUserForToken(token?: string | null): Promise<SessionUser | null> {
  const payload = readSessionToken(token);
  if (!payload) return null;
  const result = await query<UserDbRow>(
    "select id_user, nama_lengkap, username, role, status_aktif, session_version from tb_user where id_user = $1 limit 1",
    [payload.id],
  );
  const row = result.rows[0];
  if (!row || !row.status_aktif || !ROLES.includes(row.role)) return null;
  if (Number(row.session_version) !== payload.sv) return null;
  return toSessionUser(row);
}

function tokenFromRequest(request: Request): string | undefined {
  return request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  return sessionUserForToken(jar.get(SESSION_COOKIE)?.value);
}

export async function getSessionUserFromRequest(request: Request): Promise<SessionUser | null> {
  return sessionUserForToken(tokenFromRequest(request));
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AppError(401, "SESSION_REQUIRED", "Silakan masuk untuk melanjutkan.");
  if (!roles.includes(user.role)) {
    throw new AppError(403, "FORBIDDEN", "Peran Anda tidak diizinkan membuka bagian ini.");
  }
  return user;
}

export function assertActorRole(actor: SessionUser | null | undefined, ...roles: Role[]): SessionUser {
  if (!actor) throw new AppError(401, "SESSION_REQUIRED", "Silakan masuk untuk melanjutkan.");
  if (!roles.includes(actor.role)) {
    throw new AppError(403, "FORBIDDEN", "Peran Anda tidak diizinkan melakukan tindakan ini.");
  }
  return actor;
}

export type SignInResult = { token: string; user: SessionUser };

export async function signIn(username: string, password: string): Promise<SignInResult> {
  const result = await query<UserDbRow & { password: string }>(
    "select id_user, nama_lengkap, username, role, status_aktif, session_version, password from tb_user where lower(username) = lower($1) limit 1",
    [username],
  );
  const row = result.rows[0];
  // Selalu jalankan scrypt, termasuk saat user tidak ditemukan, agar waktu
  // respons tidak membocorkan keberadaan username.
  const encoded = row && typeof row.password === "string" ? row.password : DUMMY_PASSWORD_HASH;
  const passwordOk = verifyPassword(password, encoded);
  const valid = !!row && row.status_aktif && ROLES.includes(row.role) && passwordOk;

  if (!row || !valid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Username atau kata sandi salah.");
  }

  const user = toSessionUser(row);
  // Login sukses tetap dicatat; kegagalan audit tidak boleh membatalkan sesi.
  try {
    await query("insert into tb_log_aktivitas (id_user, aktivitas) values ($1, $2)", [
      user.id,
      `Login sebagai ${user.role}`,
    ]);
  } catch (error) {
    console.error("Gagal mencatat log login", error);
  }
  return { token: issueSessionToken(user, Number(row.session_version)), user };
}

/** Naikkan versi sesi agar semua token lama milik user tidak berlaku lagi. */
export async function revokeSessions(userId: number): Promise<void> {
  await query("update tb_user set session_version = session_version + 1 where id_user = $1", [userId]);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function isSecureCookie(request?: Request): boolean {
  return request
    ? process.env.NODE_ENV === "production" && !LOCAL_HOSTS.has(new URL(requestOrigin(request)).hostname)
    : process.env.NODE_ENV === "production";
}

export function sessionCookie(token: string, request?: Request) {
  return {
    name: SESSION_COOKIE,
    value: token,
    options: {
      httpOnly: true,
      secure: isSecureCookie(request),
      sameSite: "lax" as const,
      path: "/",
      maxAge: MAX_AGE,
    },
  };
}

export function clearSessionCookie(request?: Request) {
  return {
    name: SESSION_COOKIE,
    value: "",
    options: {
      httpOnly: true,
      secure: isSecureCookie(request),
      sameSite: "lax" as const,
      path: "/",
      maxAge: 0,
    },
  };
}

export function dashboardFor(role: Role): string {
  if (role === "admin") return "/admin";
  if (role === "petugas") return "/petugas";
  return "/owner";
}
