/**
 * En el teléfono no se usa (las fechas se eligen con el diálogo nativo en DateField).
 * La implementación real para el navegador está en WebDateInput.web.tsx: Metro elige
 * automáticamente el archivo .web.tsx al empaquetar la versión web.
 */
export interface WebDateInputProps {
  label: string;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  mode: 'date' | 'datetime';
}

export function WebDateInput(_props: WebDateInputProps) {
  return null;
}
