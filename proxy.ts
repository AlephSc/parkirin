import { NextResponse, type NextRequest } from "next/server";
import { dashboardFor, getSessionUserFromRequest } from "@/lib/server/auth";

const ROLES = ["admin", "petugas", "owner"] as const;

function redirectTo(request: NextRequest, path: string) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  let user = null;
  try {
    user = await getSessionUserFromRequest(request);
  } catch {
    return new NextResponse("Layanan autentikasi sedang tidak tersedia.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const path = request.nextUrl.pathname;
  const role = path.split("/")[1];

  if (path === "/login") {
    return user ? redirectTo(request, dashboardFor(user.role)) : NextResponse.next();
  }

  if (ROLES.includes(role as (typeof ROLES)[number])) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    if (user.role !== role) return redirectTo(request, dashboardFor(user.role));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/admin/:path*", "/petugas/:path*", "/owner/:path*"],
};
