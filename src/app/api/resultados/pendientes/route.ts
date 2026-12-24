import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const revalidate = 15;

export async function GET() {
  try {
    // Seleccionar únicamente id y fechaCreacion para el conteo de alertas sin joins pesados
    const ordenes = await prisma.orden.findMany({
      where: {
        resultadosCompletados: false,
        estado: { nombre: { not: "ANULADA" } },
      },
      select: {
        id: true,
        fechaCreacion: true,
      },
      orderBy: { fechaCreacion: "asc" },
    });

    return NextResponse.json(ordenes);
  } catch (error: any) {
    console.error("Error al obtener pendientes:", error);
    return NextResponse.json({ error: `Error interno al cargar pendientes: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}
