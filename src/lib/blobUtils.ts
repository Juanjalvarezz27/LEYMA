// Convierte un Blob a cadena Base64 usando FileReader nativo del navegador
export const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.split(",")[1];
      if (!base64) {
        reject(new Error("No se pudo codificar el PDF."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Error al leer el PDF generado."));
    reader.readAsDataURL(blob);
  });
