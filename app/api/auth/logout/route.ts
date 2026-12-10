import { cookies } from "next/headers";
import { clearSessionCookie, getSessionUser, revokeSessions } from "@/lib/server/auth";
import { query } from "@/lib/server/db";
import { assertSameOrigin, route } from "@/lib/server/http";

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const user = await getSessionUser();
    const jar = await cookies();
    const cookie = clearSessionCookie(request);
    jar.set(cookie.name, cookie.value, cookie.options);
    if (user) {
      await query("insert into tb_log_aktivitas (id_user, aktivitas) values ($1, $2)", [
        user.id,
        `Logout ${user.username}`,
      ]).catch(() => undefined);
      // Cabut token stateless agar tidak bisa dipakai ulang bila disalin.
      // Cookie tetap dihapus; kegagalan revokasi dicatat agar terlihat di log server.
      await revokeSessions(user.id).catch((error: unknown) => {
        console.error("Gagal mencabut sesi saat logout", error);
      });
    }
    return { ok: true };
  });
}
