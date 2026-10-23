/** Sistema visual de EcoSur: verdes y tonos oscuros, alto contraste (WCAG AA). */
export const colors = {
  brand: '#15803D',
  brandDark: '#0F2A1D',
  brandSoft: '#E8F5EC',
  accent: '#F59E0B',
  bg: '#F5F7F6',
  surface: '#FFFFFF',
  text: '#111827',
  textMuted: '#4B5563',
  textSoft: '#6B7280',
  border: '#D9DFDB',
  danger: '#B91C1C',
  dangerSoft: '#FDECEC',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  info: '#1D4ED8',
  infoSoft: '#E0E9FF',
  success: '#15803D',
  successSoft: '#E8F5EC',
  neutralSoft: '#EEF0EF',
  white: '#FFFFFF',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 6, md: 10, lg: 14, pill: 999 };

export const font = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
};

/** Altura mínima táctil recomendada (48dp en Android). */
export const TOUCH = 48;

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export const toneColors: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.neutralSoft, fg: colors.textMuted },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  info: { bg: colors.infoSoft, fg: colors.info },
};
