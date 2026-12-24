import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";

const getMetodosPago = unstable_cache(
  async () => prisma.metodoPago.findMany({ orderBy: { nombre: "asc" } }),
  ["metodos-pago"],
  { revalidate: 86400, tags: ["metodos-pago"] }
);

export async function GET() {
  try {
    const metodos = await getMetodosPago();
    const response = NextResponse.json(metodos);
    response.headers.set("Cache-Control", "private, max-age=3600, stale-while-revalidate=7200");
    return response;
  } catch (error: any) {
    return NextResponse.json({ error: `Error al cargar métodos de pago: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}
