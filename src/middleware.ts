import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, verifyAdminToken } from "@/lib/jwt";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const PUBLIC_API_AUTH_ROUTES = new Set([
  "/api/auth/login",
  "/api/auth/logout",
]);

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const method = request.method.toUpperCase();
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;

  // 1. Rutas de vistas privadas /admin/*
  if (pathname === "/admin/login") {
    if (token) {
      const session = await verifyAdminToken(token);
      if (session) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
    }
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const session = token ? await verifyAdminToken(token) : null;

    if (!session) {
      const loginUrl = new URL("/admin/login", request.url);
      const nextPath = `${pathname}${search}`;
      loginUrl.searchParams.set("next", nextPath);
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  // 2. Rutas de API /api/*
  if (pathname.startsWith("/api/")) {
    // Login y Logout siempre permitidos sin sesión previa
    if (PUBLIC_API_AUTH_ROUTES.has(pathname)) {
      return NextResponse.next();
    }

    const isAdminApi =
      pathname === "/api/admin" || pathname.startsWith("/api/admin/");
    const isMutation = MUTATION_METHODS.has(method);

    // Proteger todas las peticiones a /api/admin/* (incluye GET) y todas las mutaciones en /api/*
    if (isAdminApi || isMutation) {
      const session = token ? await verifyAdminToken(token) : null;

      if (!session) {
        return NextResponse.json(
          { error: "No autorizado" },
          { status: 401 }
        );
      }
    }

    // Los GET públicos (ej. /api/tournaments, /api/tournaments/[slug]/standings) permanecen abiertos
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/:path*"],
};
