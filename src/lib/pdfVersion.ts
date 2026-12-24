import crypto from "crypto";

// Versión de plantilla para invalidar caché cuando cambia el diseño del PDF
const PDF_TEMPLATE_VERSION = "v2";

interface OrdenParaHashPdf {
  id: number;
  fechaCreacion: Date;
  resultadosCompletados: boolean;
  paciente: {
    nombreCompleto: string;
    cedula: string | null;
    fechaNacimiento: Date;
    esBebe: boolean;
    sexo: string;
  };
  notasSubcategoria: Array<{ subcategoria: string; nota: string }>;
  detalles: Array<{
    id: string;
    cantidad: number;
    resultado: {
      valoresReferencia: string | null;
      observaciones: string | null;
      firmado: boolean;
      valores: Array<{ valorIngresado: string }>;
      procesadoPor: { id: string } | null;
    } | null;
  }>;
}

// Calcula un hash determinista del contenido clínico para versionar URLs de PDF
export function calcularHashPdfOrden(orden: OrdenParaHashPdf): string {
  const notasOrdenadas = [...orden.notasSubcategoria]
    .map((n) => ({ subcategoria: n.subcategoria, nota: n.nota }))
    .sort((a, b) => a.subcategoria.localeCompare(b.subcategoria));

  const detallesOrdenados = [...orden.detalles]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((d) => ({
      id: d.id,
      cantidad: d.cantidad,
      resultado: d.resultado
        ? {
            firmado: d.resultado.firmado,
            observaciones: d.resultado.observaciones,
            valoresReferencia: d.resultado.valoresReferencia,
            procesadoPorId: d.resultado.procesadoPor?.id ?? null,
            valores: d.resultado.valores.map((v) => v.valorIngresado),
          }
        : null,
    }));

  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        v: PDF_TEMPLATE_VERSION,
        id: orden.id,
        fechaCreacion: orden.fechaCreacion.getTime(),
        resultadosCompletados: orden.resultadosCompletados,
        paciente: {
          nombreCompleto: orden.paciente.nombreCompleto,
          cedula: orden.paciente.cedula,
          fechaNacimiento: orden.paciente.fechaNacimiento.getTime(),
          esBebe: orden.paciente.esBebe,
          sexo: orden.paciente.sexo,
        },
        notasSubcategoria: notasOrdenadas,
        detalles: detallesOrdenados,
      })
    )
    .digest("hex")
    .slice(0, 16);
}
