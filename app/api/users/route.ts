import { requireRole } from "@/lib/server/auth";
import { assertSameOrigin, readJson, route } from "@/lib/server/http";
import { createUser, listUsers } from "@/lib/server/services/users";

export async function GET() {
  return route(async () => ({ items: await listUsers(await requireRole("admin")) }));
}

export async function POST(request: Request) {
  return route(async () => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    return createUser(actor, await readJson(request));
  }, 201);
}
