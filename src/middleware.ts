import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const RUTAS_SOLO_ADMIN = [
  "/home/pruebas",
  "/home/estadisticas",
  "/home/monedero",
  "/home/costos",
  "/home/facturero",
];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSessionCookie =
    req.cookies.has("next-auth.session-token") ||
    req.cookies.has("__Secure-next-auth.session-token");

  // 1. Proteger APIs privadas evitando getToken() cuando no hay cookie de sesión
  if (pathname.startsWith("/api/")) {
    if (!hasSessionCookie) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // 2. Login (/): evitar descifrado JWE cuando el visitante no tiene cookie
  if (pathname === "/") {
    if (!hasSessionCookie) {
      return NextResponse.next();
    }
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (token) {
      return NextResponse.redirect(new URL("/home", req.url));
    }
    return NextResponse.next();
  }

  // 3. Rutas protegidas de /home
  if (pathname.startsWith("/home")) {
    if (!hasSessionCookie) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
    if (!token) {
      return NextResponse.redirect(new URL("/", req.url));
    }

    if (token.rol !== "ADMIN") {
      const intentaEntrarRutaAdmin = RUTAS_SOLO_ADMIN.some((ruta) => pathname.startsWith(ruta));
      if (intentaEntrarRutaAdmin) {
        return NextResponse.redirect(new URL("/home", req.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  // Protege login, panel y APIs privadas (excluye auth, PDF público y pdf-data)
  matcher: ["/", "/home/:path*", "/api/((?!auth|resultados/pdf).*)"],
};
