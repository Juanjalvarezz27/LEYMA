import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";

const getBioanalistas = unstable_cache(
  async () =>
    prisma.usuario.findMany({
      where: {
        rol: { nombre: "ADMIN" },
        activo: true,
        pinFirma: { not: null },
      },
      select: { id: true, nombre: true },
    }),
  ["bioanalistas"],
  { revalidate: 3600, tags: ["bioanalistas"] }
);

export async function GET() {
  try {
    const bioanalistas = await getBioanalistas();
    const response = NextResponse.json(bioanalistas);
    response.headers.set("Cache-Control", "private, max-age=300, stale-while-revalidate=600");
    return response;
  } catch (error: any) {
    return NextResponse.json({ error: `Error al obtener lista de bioanalistas: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}
