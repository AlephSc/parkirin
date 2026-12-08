import { cookies } from "next/headers";
import { clearSessionCookie, getSessionUser } from "@/lib/server/auth";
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
    }
    return { ok: true };
  });
}
