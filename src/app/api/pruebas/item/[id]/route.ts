import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import prisma from "@/lib/prisma";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    // Actualización rápida de estado activo/inactivo
    if (body.activa !== undefined && Object.keys(body).length === 1) {
      const actualizado = await prisma.prueba.update({
        where: { id },
        data: { activa: body.activa },
      });
      revalidateTag("catalogo-pruebas", { expire: 0 });
      return NextResponse.json(actualizado);
    }

    // Edición individual completa
    const actualizado = await prisma.prueba.update({
      where: { id },
      data: {
        codigo: body.codigo?.toUpperCase(),
        nombre: body.nombre?.toUpperCase(),
        precioUSD: body.precioUSD !== undefined ? parseFloat(body.precioUSD) : undefined,
        unidades: body.unidades !== undefined ? body.unidades : undefined,
        valoresReferencia: body.valoresReferencia !== undefined ? body.valoresReferencia : undefined,
        opcionesPredefinidas: body.opcionesPredefinidas !== undefined ? body.opcionesPredefinidas : undefined,
        categoriaVisual: body.categoriaVisual !== undefined ? body.categoriaVisual : undefined,
        subcategoriaVisual: body.subcategoriaVisual !== undefined ? body.subcategoriaVisual : undefined,
        subcategoriaId: body.subcategoriaId !== undefined ? body.subcategoriaId : undefined,
        ordenVisual: body.ordenVisual !== undefined ? parseInt(body.ordenVisual) : undefined,
        activa: body.activa !== undefined ? body.activa : undefined,
      },
    });

    revalidateTag("catalogo-pruebas", { expire: 0 });
    return NextResponse.json(actualizado);
  } catch (error: any) {
    return NextResponse.json({ error: `Error al actualizar la prueba individual: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}
