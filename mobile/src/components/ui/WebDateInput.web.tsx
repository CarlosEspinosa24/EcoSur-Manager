import { colors, font, fonts, radius, spacing } from '@/theme';
import type { WebDateInputProps } from './WebDateInput';

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO UTC → 'AAAA-MM-DDTHH:mm' en hora local (formato de <input type="datetime-local">). */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Selector de fecha del navegador (solo versión web de pruebas). */
export function WebDateInput({ label, value, onChange, mode }: WebDateInputProps) {
  const inputValue = value ? (mode === 'date' ? value.slice(0, 10) : toLocalInput(value)) : '';
  return (
    <input
      aria-label={label}
      type={mode === 'date' ? 'date' : 'datetime-local'}
      value={inputValue}
      onChange={(e) => {
        const v = e.target.value;
        if (!v) return onChange(null);
        onChange(mode === 'date' ? v : new Date(v).toISOString());
      }}
      style={{
        flex: 1,
        minHeight: 48,
        fontSize: font.md,
        color: colors.text,
        backgroundColor: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: radius.md,
        padding: `0 ${spacing.md}px`,
        fontFamily: fonts.body,
      }}
    />
  );
}
