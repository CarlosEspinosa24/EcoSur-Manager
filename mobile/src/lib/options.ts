/** Opciones predefinidas de la app (no son condiciones comerciales). */

/** Unidades de medida comunes para productos y servicios. */
export const UNITS = ['pieza', 'servicio', 'metro', 'kit', 'juego', 'lote', 'hora', 'equipo'];

/** Vigencias rápidas para cotizaciones (días). */
export const VALIDITY_DAYS = [7, 15, 30];

/**
 * Agrega o quita una frase de un texto de varias líneas (una frase por línea).
 * Así las opciones tocadas se combinan con lo que el usuario escriba a mano.
 */
export function toggleLine(text: string, phrase: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const exists = lines.includes(phrase);
  return (exists ? lines.filter((l) => l !== phrase) : [...lines, phrase]).join('\n');
}

export const linesOf = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);
