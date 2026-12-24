import { Suspense } from "react";
import CotizacionClient from "./CotizacionClient";

export default function CotizacionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-fondo flex items-center justify-center font-sans text-texto-secundario text-sm font-medium">
          Cargando cotización...
        </div>
      }
    >
      <CotizacionClient />
    </Suspense>
  );
}
