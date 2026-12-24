const CARACAS_OFFSET_MS = 4 * 60 * 60 * 1000;

export function getCaracasDateString(date: Date = new Date()): string {
  // Venezuela es UTC-4 fijo sin DST: evita instanciar ICU con toLocaleString en bucles
  const caracas = new Date(date.getTime() - CARACAS_OFFSET_MS);
  const year = caracas.getUTCFullYear();
  const month = String(caracas.getUTCMonth() + 1).padStart(2, "0");
  const day = String(caracas.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCaracasTodayBounds() {
  const dateString = getCaracasDateString();
  return getCaracasBoundsForDate(dateString);
}

export function getCaracasBoundsForDate(dateString: string) {
  const inicio = new Date(`${dateString}T00:00:00.000-04:00`);
  const fin = new Date(`${dateString}T23:59:59.999-04:00`);
  return { inicio, fin };
}

export function subtractDaysCaracas(days: number): string {
  const caracasString = getCaracasDateString();
  const dateObj = new Date(`${caracasString}T12:00:00.000Z`); 
  dateObj.setUTCDate(dateObj.getUTCDate() - days);
  
  const year = dateObj.getUTCFullYear();
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCaracasThisMonthBounds() {
  const dateString = getCaracasDateString();
  const [year, month] = dateString.split("-");
  
  const inicio = new Date(`${year}-${month}-01T00:00:00.000-04:00`);
  
  const nextMonth = parseInt(month) === 12 ? 1 : parseInt(month) + 1;
  const yearOfNextMonth = parseInt(month) === 12 ? parseInt(year) + 1 : parseInt(year);
  const lastDayObj = new Date(Date.UTC(yearOfNextMonth, nextMonth - 1, 0));
  const lastDay = String(lastDayObj.getUTCDate()).padStart(2, '0');
  
  const fin = new Date(`${year}-${month}-${lastDay}T23:59:59.999-04:00`);
  
  return { inicio, fin };
}

export function formatToCaracasDateString(date: Date): string {
  return getCaracasDateString(date);
}

export function calcularEdadExacta(fechaString: string | Date | undefined): string {
  if (!fechaString) return "N/A";
  
  const hoy = new Date();
  const fechaNac = new Date(fechaString);
  
  if (isNaN(fechaNac.getTime())) return "N/A";

  let anos = hoy.getFullYear() - fechaNac.getFullYear();
  let meses = hoy.getMonth() - fechaNac.getMonth();
  let dias = hoy.getDate() - fechaNac.getDate();

  if (dias < 0) {
    meses--;
    const ultimoDiaMesAnterior = new Date(hoy.getFullYear(), hoy.getMonth(), 0).getDate();
    dias += ultimoDiaMesAnterior;
  }
  
  if (meses < 0) {
    anos--;
    meses += 12;
  }

  if (anos > 0) {
    return `${anos} ${anos === 1 ? 'Año' : 'Años'}`;
  } else if (meses > 0) {
    return `${meses} ${meses === 1 ? 'Mes' : 'Meses'}`;
  } else {
    // Si tiene 0 días (nació hoy), mostrar 1 Día para no poner 0 Días
    const diasMostrar = dias === 0 ? 1 : dias;
    return `${diasMostrar} ${diasMostrar === 1 ? 'Día' : 'Días'}`;
  }
}
