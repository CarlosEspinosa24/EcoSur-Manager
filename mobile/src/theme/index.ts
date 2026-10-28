/**
 * Sistema de diseño de EcoSur Manager.
 *
 * Tres capas (de la skill design-system):
 *   1. palette   → valores crudos (primitivos). No se usan directamente en pantallas.
 *   2. colors    → propósito (semánticos): fondo, superficie, texto, marca, estados.
 *   3. component → valores por componente (botón, campo, tarjeta, barra de pestañas).
 *
 * Identidad: verde bosque (energía limpia, confianza) + ámbar solar como acento.
 * Estilo: plano y accesible (recomendación para servicios técnicos), con elevación sutil.
 * Todos los pares texto/fondo cumplen WCAG AA (≥ 4.5:1).
 */
import { Platform } from 'react-native';

// ---------------------------------------------------------------------------
// 1. Primitivos
// ---------------------------------------------------------------------------
export const palette = {
  green50: '#EEF7F1',
  green100: '#D7EEDF',
  green200: '#A9D9B9',
  green600: '#16A34A',
  green700: '#15803D', // 5.0:1 sobre blanco
  green800: '#166534',
  green900: '#0F3D25',
  forest950: '#0A2418', // fondo de marca (login, tarjeta principal)
  amber50: '#FFF7E6',
  amber100: '#FDECC8',
  amber600: '#B45309', // 5.0:1 sobre blanco
  amber500: '#F59E0B',
  red50: '#FDEEEE',
  red200: '#EBB8B8',
  red700: '#B91C1C',
  blue50: '#EAF1FE',
  blue700: '#1D4ED8',
  neutral0: '#FFFFFF',
  neutral25: '#F7F8F7',
  neutral50: '#F1F3F2',
  neutral100: '#E7EAE8',
  neutral200: '#D5DAD7',
  neutral400: '#8A938E',
  neutral500: '#66706A', // 5.0:1 sobre blanco
  neutral600: '#4B5550',
  neutral800: '#1F2924',
  neutral900: '#111814',
} as const;

// ---------------------------------------------------------------------------
// 2. Semánticos (los nombres anteriores se conservan para compatibilidad)
// ---------------------------------------------------------------------------
export const colors = {
  // Marca
  brand: palette.green700,
  brandPressed: palette.green800,
  brandDark: palette.forest950,
  brandSoft: palette.green50,
  brandBorder: palette.green200,
  accent: palette.amber500,
  // Superficies
  bg: palette.neutral25,
  surface: palette.neutral0,
  surfaceMuted: palette.neutral50,
  border: palette.neutral200,
  borderSubtle: palette.neutral100,
  // Texto
  text: palette.neutral900,
  textMuted: palette.neutral600,
  textSoft: palette.neutral500,
  textOnBrand: palette.neutral0,
  textOnBrandMuted: '#B9D8C5', // 7.9:1 sobre forest950
  onBrandDivider: 'rgba(255, 255, 255, 0.12)',
  // Estados
  danger: palette.red700,
  dangerSoft: palette.red50,
  dangerBorder: palette.red200,
  warning: palette.amber600,
  warningSoft: palette.amber50,
  info: palette.blue700,
  infoSoft: palette.blue50,
  success: palette.green700,
  successSoft: palette.green50,
  neutralSoft: palette.neutral50,
  white: palette.neutral0,
  focus: palette.green600,
  scrim: 'rgba(10, 36, 24, 0.55)',
};

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export const toneColors: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.neutralSoft, fg: colors.textMuted },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  info: { bg: colors.infoSoft, fg: colors.info },
};

// ---------------------------------------------------------------------------
// Escalas
// ---------------------------------------------------------------------------
/** Ritmo de 4 pt. */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

/** Tamaños de texto (escala 12-14-16-18-22-28). */
export const font = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 };

/** Familias cargadas en el layout raíz (Plus Jakarta Sans para títulos, Inter para texto). */
export const fonts = {
  heading: 'PlusJakartaSans_700Bold',
  headingStrong: 'PlusJakartaSans_800ExtraBold',
  headingMedium: 'PlusJakartaSans_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

/** Estilos de texto con interlineado (≈1.35–1.5). */
export const typography = {
  display: { fontFamily: fonts.headingStrong, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  subtitle: { fontFamily: fonts.headingMedium, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 23 },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  label: { fontFamily: fonts.bodySemibold, fontSize: 13, lineHeight: 18, letterSpacing: 0.2 },
  overline: { fontFamily: fonts.bodySemibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8 },
  money: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 22 },
  moneyLarge: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
} as const;

export const iconSize = { sm: 16, md: 20, lg: 24, xl: 32 };

/** Elevación consistente (sombra suave en iOS/web, elevation en Android). */
const shadow = (y: number, blur: number, opacity: number, elevation: number) =>
  Platform.select({
    android: { elevation },
    default: { shadowColor: '#0A2418', shadowOffset: { width: 0, height: y }, shadowOpacity: opacity, shadowRadius: blur },
  });

export const elevation = {
  none: {},
  sm: shadow(1, 3, 0.06, 1),
  md: shadow(4, 12, 0.08, 3),
  lg: shadow(8, 24, 0.12, 6),
};

/** Duraciones de animación (salidas más cortas que entradas). */
export const motion = { fast: 120, base: 200, slow: 280, pressedScale: 0.98 };

/** Altura mínima táctil recomendada (48 dp en Android). */
export const TOUCH = 48;

/**
 * Diseño adaptable: ancho máximo del contenido en tablet/escritorio. Desde `sidebarBreakpoint` la
 * navegación pasa a una barra lateral y el Inicio usa dos columnas (`wideContentMaxWidth`).
 */
export const layout = {
  contentMaxWidth: 760,
  wideBreakpoint: 768,
  gutter: 16,
  gutterWide: 24,
  sidebarBreakpoint: 1024,
  sidebarWidth: 232,
  wideContentMaxWidth: 1160,
};

// ---------------------------------------------------------------------------
// 3. Componentes
// ---------------------------------------------------------------------------
export const component = {
  button: { height: TOUCH, compactHeight: 40, radius: radius.md },
  input: { height: TOUCH, radius: radius.md, borderWidth: 1, focusBorderWidth: 2 },
  card: { radius: radius.lg, padding: spacing.lg },
  header: { background: colors.surface, tint: colors.text, border: colors.borderSubtle },
  tabBar: { background: colors.surface, active: colors.brand, inactive: palette.neutral500, border: colors.borderSubtle },
};
