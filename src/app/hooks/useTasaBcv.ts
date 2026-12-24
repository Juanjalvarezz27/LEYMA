import { useState, useEffect, useCallback } from "react";

interface TasaBCVState {
  tasa: number | null;
  loading: boolean;
  error: string | null;
  actualizar: () => Promise<void>;
  ultimaActualizacion: string | null;
}

const TASA_POR_DEFECTO = 600;
const CACHE_TTL_MS = 30 * 60 * 1000;

// Caché compartida en memoria entre páginas para evitar refetches y re-renders al navegar
let cachedTasaMemoria: { tasa: number; fecha: string; timestamp: number } | null = null;
let pendingFetchPromise: Promise<number> | null = null;

async function fetchTasaDesdeAPIs(): Promise<number> {
  try {
    const response = await fetch("https://api.exchangerate-api.com/v4/latest/USD", {
      cache: "no-store",
    });

    if (response.ok) {
      const data = await response.json();
      if (data?.rates?.VES) {
        return data.rates.VES;
      }
    }

    const backupResponse = await fetch("https://ve.dolarapi.com/v1/dolares/oficial", {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });

    if (backupResponse.ok) {
      const backupData = await backupResponse.json();
      if (backupData && typeof backupData.promedio === "number") {
        return backupData.promedio;
      }
    }

    throw new Error("No se pudo obtener tasa de ninguna fuente");
  } catch {
    try {
      const tasaGuardada = localStorage.getItem("tasa_bcv");
      if (tasaGuardada) {
        const parsed = JSON.parse(tasaGuardada);
        if (parsed.tasa && Date.now() - new Date(parsed.fecha).getTime() < 24 * 60 * 60 * 1000) {
          return parsed.tasa;
        }
      }
    } catch {
      // Ignorar fallo de localStorage
    }
    return TASA_POR_DEFECTO;
  }
}

const useTasaBCV = (): TasaBCVState => {
  const tieneCacheVigente = cachedTasaMemoria !== null && Date.now() - cachedTasaMemoria.timestamp < CACHE_TTL_MS;

  const [tasa, setTasa] = useState<number | null>(tieneCacheVigente ? cachedTasaMemoria!.tasa : null);
  const [loading, setLoading] = useState(!tieneCacheVigente);
  const [error, setError] = useState<string | null>(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState<string | null>(
    tieneCacheVigente ? cachedTasaMemoria!.fecha : null
  );

  const actualizar = useCallback(async (forzar = false) => {
    if (!forzar && cachedTasaMemoria && Date.now() - cachedTasaMemoria.timestamp < CACHE_TTL_MS) {
      setTasa(cachedTasaMemoria.tasa);
      setUltimaActualizacion(cachedTasaMemoria.fecha);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Deduplicar peticiones simultáneas entre componentes montados al mismo tiempo
      if (!pendingFetchPromise) {
        pendingFetchPromise = fetchTasaDesdeAPIs().finally(() => {
          pendingFetchPromise = null;
        });
      }

      const nuevaTasa = await pendingFetchPromise;
      const ahoraIso = new Date().toISOString();

      cachedTasaMemoria = { tasa: nuevaTasa, fecha: ahoraIso, timestamp: Date.now() };
      setTasa(nuevaTasa);
      setUltimaActualizacion(ahoraIso);

      try {
        localStorage.setItem("tasa_bcv", JSON.stringify({ tasa: nuevaTasa, fecha: ahoraIso }));
      } catch {
        // Ignorar cuota de almacenamiento llena
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Error desconocido";
      setError(`Error al obtener tasa: ${errorMessage}`);
      setTasa(TASA_POR_DEFECTO);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    actualizar(false);

    // Actualizar cada 30 minutos solo en horario laboral (8 AM a 5 PM)
    const intervalo = setInterval(() => {
      const hora = new Date().getHours();
      if (hora >= 8 && hora < 17) {
        actualizar(true);
      }
    }, CACHE_TTL_MS);

    return () => clearInterval(intervalo);
  }, [actualizar]);

  return {
    tasa,
    loading,
    error,
    actualizar: () => actualizar(true),
    ultimaActualizacion,
  };
};

export default useTasaBCV;
