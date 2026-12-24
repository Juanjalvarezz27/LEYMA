import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../../../app/api/auth/[...nextauth]/route";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionUserId = (session?.user as { id?: string } | undefined)?.id;
    if (!session?.user?.email || !sessionUserId) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const { ordenId, resultados, accion, pin, bioanalistaId, notasSubcategoria } = body;

    if (!ordenId || !resultados || resultados.length === 0) {
      return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
    }

    const ordenExistente = await prisma.orden.findUnique({
      where: { id: ordenId },
      select: { id: true, pacienteId: true },
    });

    if (!ordenExistente) {
      throw new Error("Orden inválida: La orden no existe en el sistema.");
    }

    if (!ordenExistente.pacienteId) {
      throw new Error("Orden inválida: Falta relación crítica con el paciente.");
    }

    let validadorId = sessionUserId;
    let validacionActiva = false;

    if (accion === "EDITAR") {
      if (!pin) return NextResponse.json({ error: "Falta la clave maestra." }, { status: 400 });
      if (pin !== process.env.CLAVE_MAESTRA) {
        return NextResponse.json({ error: "Clave maestra incorrecta." }, { status: 403 });
      }
      validacionActiva = true;
    } else if (accion === "FIRMAR") {
      if (!pin || !bioanalistaId) return NextResponse.json({ error: "Faltan credenciales de validación." }, { status: 400 });

      const bioanalista = await prisma.usuario.findFirst({
        where: { id: bioanalistaId, pinFirma: pin, activo: true },
        select: { id: true },
      });

      if (!bioanalista) return NextResponse.json({ error: "PIN incorrecto para la bioanalista seleccionada." }, { status: 403 });

      validadorId = bioanalista.id;
      validacionActiva = true;
    }

    await prisma.$transaction(
      async (tx) => {
        // Precargar resultados y sus valores existentes en una sola consulta para evitar N+1
        const detalleIds = resultados.map((r: any) => r.detalleOrdenId);
        const existingResultsList = await tx.resultadoPrueba.findMany({
          where: { detalleOrdenId: { in: detalleIds } },
          include: {
            valores: { select: { id: true, pruebaId: true, valorIngresado: true } },
          },
        });
        const existingResultsMap = new Map(existingResultsList.map((r) => [r.detalleOrdenId, r]));

        const valoresACrear: Array<{ resultadoId: string; pruebaId: string; valorIngresado: string }> = [];
        const valoresAActualizar: Array<{ id: string; valorIngresado: string }> = [];
        const idsAEliminar: string[] = [];

        for (const res of resultados) {
          const currentRes = existingResultsMap.get(res.detalleOrdenId);

          // Omitir exámenes ya firmados cuando no se está en modo edición
          if (currentRes?.firmado && accion !== "EDITAR") continue;

          const debeFirmarEste = validacionActiva && (res.marcadoParaFirma || accion === "EDITAR");
          const nextUsuarioId =
            accion === "EDITAR"
              ? currentRes?.usuarioId || sessionUserId
              : debeFirmarEste
                ? validadorId
                : currentRes?.usuarioId || sessionUserId;
          const nextFirmado =
            accion === "EDITAR" ? (currentRes?.firmado ?? true) : debeFirmarEste ? true : currentRes?.firmado || false;
          const nextFecha =
            accion === "EDITAR"
              ? currentRes?.fechaProcesado || new Date()
              : debeFirmarEste
                ? new Date()
                : currentRes?.fechaProcesado || new Date();
          const nextObs = res.observaciones || null;
          const nextRef = res.valoresReferencia || null;

          let resultadoId: string;
          if (currentRes) {
            resultadoId = currentRes.id;
            const headerCambio =
              currentRes.observaciones !== nextObs ||
              currentRes.valoresReferencia !== nextRef ||
              currentRes.usuarioId !== nextUsuarioId ||
              currentRes.firmado !== nextFirmado;

            if (headerCambio) {
              await tx.resultadoPrueba.update({
                where: { id: currentRes.id },
                data: {
                  observaciones: nextObs,
                  valoresReferencia: nextRef,
                  usuarioId: nextUsuarioId,
                  firmado: nextFirmado,
                  fechaProcesado: nextFecha,
                },
              });
            }
          } else {
            const creado = await tx.resultadoPrueba.create({
              data: {
                detalleOrdenId: res.detalleOrdenId,
                usuarioId: nextUsuarioId,
                firmado: nextFirmado,
                observaciones: nextObs,
                valoresReferencia: nextRef,
                fechaProcesado: nextFecha,
              },
              select: { id: true },
            });
            resultadoId = creado.id;
          }

          // Agrupar valores precargados por pruebaId para detectar solo diferencias reales
          const existingValoresByPrueba = new Map<string, Array<{ id: string; valorIngresado: string }>>();
          for (const ev of currentRes?.valores || []) {
            const lista = existingValoresByPrueba.get(ev.pruebaId) || [];
            lista.push({ id: ev.id, valorIngresado: ev.valorIngresado });
            existingValoresByPrueba.set(ev.pruebaId, lista);
          }

          for (const v of res.valores) {
            const existentes = existingValoresByPrueba.get(v.pruebaId);
            const itemExistente = existentes && existentes.length > 0 ? existentes.shift() : undefined;

            if (itemExistente) {
              if (itemExistente.valorIngresado !== v.valorIngresado) {
                valoresAActualizar.push({ id: itemExistente.id, valorIngresado: v.valorIngresado });
              }
            } else {
              valoresACrear.push({
                resultadoId,
                pruebaId: v.pruebaId,
                valorIngresado: v.valorIngresado,
              });
            }
          }

          for (const sobrantes of existingValoresByPrueba.values()) {
            for (const s of sobrantes) {
              idsAEliminar.push(s.id);
            }
          }
        }

        // Aplicar inserciones, eliminaciones y actualizaciones en lote
        if (valoresACrear.length > 0) {
          await tx.valorResultado.createMany({ data: valoresACrear });
        }

        if (idsAEliminar.length > 0) {
          await tx.valorResultado.deleteMany({ where: { id: { in: idsAEliminar } } });
        }

        if (valoresAActualizar.length > 0) {
          await Promise.all(
            valoresAActualizar.map((v) =>
              tx.valorResultado.update({
                where: { id: v.id },
                data: { valorIngresado: v.valorIngresado },
              })
            )
          );
        }

        // Verificar si todos los detalles de la orden ya están firmados
        const allDetalles = await tx.detalleOrden.findMany({
          where: { ordenId },
          select: { resultado: { select: { firmado: true } } },
        });

        const allSigned = allDetalles.length > 0 && allDetalles.every((d) => d.resultado?.firmado === true);

        await tx.orden.update({
          where: { id: ordenId },
          data: { resultadosCompletados: allSigned },
        });

        // Procesar notas por subcategoría si vienen en el payload
        if (notasSubcategoria && notasSubcategoria.length > 0) {
          await Promise.all(
            notasSubcategoria.map((ns: any) => {
              if (!ns.nota || ns.nota.trim() === "") {
                return tx.notaSubcategoriaOrden.deleteMany({
                  where: { ordenId, subcategoria: ns.subcategoria },
                });
              }
              return tx.notaSubcategoriaOrden.upsert({
                where: { ordenId_subcategoria: { ordenId, subcategoria: ns.subcategoria } },
                update: { nota: ns.nota },
                create: { ordenId, subcategoria: ns.subcategoria, nota: ns.nota },
              });
            })
          );
        }
      },
      {
        maxWait: 5000,
        timeout: 10000,
      }
    );

    // Invalidar ISR de la página pública de validación
    revalidatePath(`/validar/${ordenId}`);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error al guardar resultados:", error);
    return NextResponse.json({ error: `Error interno al procesar los resultados: ${error?.message || "Desconocido"}` }, { status: 500 });
  }
}
