import { cookies } from "next/headers";
import { z } from "zod";
import { sessionCookie, signIn } from "@/lib/server/auth";
import { assertSameOrigin, readJson, route } from "@/lib/server/http";
import { assertRateLimit, clearAttempts, rateLimitKey, recordAttempt } from "@/lib/server/rate-limit";
import { parseInput } from "@/lib/server/validate";

const schema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi.").max(50),
  password: z.string().min(1, "Kata sandi wajib diisi.").max(200),
});

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const data = parseInput(schema, await readJson(request));
    const key = rateLimitKey(request, data.username);
    assertRateLimit(key, { global: true });
    const { token, user } = await signIn(data.username, data.password).catch((error: unknown) => {
      recordAttempt(key, { global: true });
      throw error;
    });
    clearAttempts(key);
    const cookie = sessionCookie(token, request);
    const jar = await cookies();
    jar.set(cookie.name, cookie.value, cookie.options);
    return { user };
  });
}
