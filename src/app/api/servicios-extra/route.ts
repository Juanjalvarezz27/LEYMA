import { NextResponse } from "next/server";
import { unstable_cache, revalidateTag } from "next/cache";
import prisma from "@/lib/prisma";

// Consulta cacheada de servicios extra invalidada en mutaciones
const getServiciosExtra = unstable_cache(
  async (todos: boolean) => {
    return prisma.servicioExtra.findMany({
      where: todos ? {} : { activo: true },
      orderBy: { precioUSD: "asc" },
    });
  },
  ["servicios-extra"],
  { revalidate: 3600, tags: ["servicios-extra"] }
);

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const todos = searchParams.get("todos") === "true";

    const servicios = await getServiciosExtra(todos);
    return NextResponse.json(servicios, {
      headers: {
        "Cache-Control": todos ? "private, no-cache" : "private, max-age=120, stale-while-revalidate=300",
      },
    });
  } catch (error: any) {
    console.error("Error al cargar servicios extra:", error);
    return NextResponse.json({ error: `Error interno al cargar servicios: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { nombre, precioUSD, activo } = body;

    if (!nombre || precioUSD === undefined) {
      return NextResponse.json({ error: "El nombre y precio son obligatorios" }, { status: 400 });
    }

    const nuevoServicio = await prisma.servicioExtra.create({
      data: {
        nombre,
        precioUSD: parseFloat(precioUSD),
        activo: activo !== undefined ? activo : true,
      },
    });

    revalidateTag("servicios-extra", { expire: 0 });
    return NextResponse.json(nuevoServicio);
  } catch (error: any) {
    console.error("Error al crear servicio extra:", error);
    if (error.code === "P2002") {
      return NextResponse.json({ error: `Ya existe un servicio extra con ese nombre: ${error?.message || "Desconocido"}` }, { status: 400 });
    }
    return NextResponse.json({ error: "Error interno al guardar" }, { status: 500 });
  }
}
