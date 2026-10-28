import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleProp,
  StyleSheet,
  Text as RNText,
  TextProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  colors,
  component,
  elevation,
  fonts,
  iconSize,
  layout,
  motion,
  radius,
  spacing,
  Tone,
  toneColors,
  typography,
} from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------- Texto ----------

type Variant = 'display' | 'title' | 'subtitle' | 'body' | 'bodyStrong' | 'muted' | 'small' | 'label' | 'overline' | 'money' | 'moneyLarge';

const variantStyle: Record<Variant, object> = {
  display: { ...typography.display, color: colors.text },
  title: { ...typography.title, color: colors.text },
  subtitle: { ...typography.subtitle, color: colors.text },
  body: { ...typography.body, color: colors.text },
  bodyStrong: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.muted, color: colors.textMuted },
  small: { ...typography.small, color: colors.textSoft },
  label: { ...typography.label, color: colors.textMuted },
  overline: { ...typography.overline, color: colors.textSoft, textTransform: 'uppercase' },
  money: { ...typography.money, color: colors.text, fontVariant: ['tabular-nums'] },
  moneyLarge: { ...typography.moneyLarge, color: colors.text, fontVariant: ['tabular-nums'] },
};

/**
 * Con fuentes personalizadas, Android ignora fontWeight (cada grosor es otro archivo).
 * Traducimos el grosor pedido a la familia de Inter correspondiente.
 */
const WEIGHT_FAMILY: Record<string, string> = {
  '500': fonts.bodyMedium,
  '600': fonts.bodySemibold,
  '700': fonts.bodyBold,
  '800': fonts.bodyBold,
  bold: fonts.bodyBold,
};

export function Text({ variant = 'body', style, ...props }: TextProps & { variant?: Variant }) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const weightFamily = flat?.fontWeight && !flat.fontFamily ? WEIGHT_FAMILY[String(flat.fontWeight)] : undefined;
  return (
    <RNText
      {...props}
      style={[variantStyle[variant], style, weightFamily ? { fontFamily: weightFamily, fontWeight: 'normal' } : null]}
    />
  );
}

// ---------- Diseño adaptable ----------

/** Márgenes y ancho máximo según el tamaño de pantalla (teléfono, tablet, escritorio). */
export function useContentLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= layout.wideBreakpoint;
  return { wide, gutter: wide ? layout.gutterWide : layout.gutter, maxWidth: layout.contentMaxWidth };
}

/** Contenedor que centra el contenido y limita su ancho en pantallas grandes. */
export function ContentWidth({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { maxWidth } = useContentLayout();
  return <View style={[{ width: '100%', maxWidth, alignSelf: 'center' }, style]}>{children}</View>;
}

// ---------- Contenedores ----------

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  /** Si la pantalla tiene encabezado nativo, no se agrega margen superior. */
  edges?: ('top' | 'bottom')[];
  /** Ancho máximo propio (p. ej. el Inicio en dos columnas en escritorio). */
  maxWidth?: number;
  /** Para desplazar la pantalla desde código (p. ej. volver arriba al mostrar una respuesta). */
  scrollRef?: Ref<ScrollViewInstance>;
}

export function Screen({ children, scroll = true, refreshing, onRefresh, padded = true, edges = [], maxWidth: ownMaxWidth, scrollRef }: ScreenProps) {
  const layoutValues = useContentLayout();
  const { gutter } = layoutValues;
  const maxWidth = ownMaxWidth ?? layoutValues.maxWidth;
  const content: ViewStyle = { width: '100%', maxWidth, alignSelf: 'center', gap: spacing.md, ...(padded ? { padding: gutter } : null) };
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[content, styles.scrollBottom]}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[colors.brand]} tintColor={colors.brand} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = spacing.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={styles.sectionTitle}>
      <Text variant="overline" accessibilityRole="header">
        {children}
      </Text>
      {action}
    </Row>
  );
}

/**
 * Par etiqueta / valor para pantallas de detalle.
 * `stacked` coloca el valor debajo (para textos largos como direcciones).
 */
export function KeyValue({ label, value, strong, stacked }: { label: string; value?: ReactNode; strong?: boolean; stacked?: boolean }) {
  if (value === null || value === undefined || value === '') return null;
  const isText = typeof value === 'string' || typeof value === 'number';
  if (stacked) {
    return (
      <View style={styles.kvStacked}>
        <Text variant="small">{label}</Text>
        {isText ? <Text>{value}</Text> : value}
      </View>
    );
  }
  return (
    <Row style={styles.kv}>
      <Text variant="muted" style={styles.kvLabel}>
        {label}
      </Text>
      {isText ? (
        <Text variant={strong ? 'money' : 'body'} style={styles.kvValue}>
          {value}
        </Text>
      ) : (
        value
      )}
    </Row>
  );
}

// ---------- Botones ----------

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  accessibilityHint?: string;
}

const buttonColors: Record<ButtonVariant, { bg: string; bgPressed: string; fg: string; border: string }> = {
  primary: { bg: colors.brand, bgPressed: colors.brandPressed, fg: colors.white, border: colors.brand },
  secondary: { bg: colors.surface, bgPressed: colors.surfaceMuted, fg: colors.text, border: colors.border },
  danger: { bg: colors.surface, bgPressed: colors.dangerSoft, fg: colors.danger, border: colors.dangerBorder },
  ghost: { bg: 'transparent', bgPressed: colors.brandSoft, fg: colors.brand, border: 'transparent' },
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style, compact, accessibilityHint }: ButtonProps) {
  const c = buttonColors[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      hitSlop={compact ? 4 : 0}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: pressed ? c.bgPressed : c.bg,
          borderColor: c.border,
          opacity: inactive ? 0.5 : 1,
          transform: [{ scale: pressed && !inactive ? motion.pressedScale : 1 }],
        },
        variant === 'primary' && !inactive && elevation.sm,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <>
          {!!icon && <Ionicons name={icon} size={compact ? iconSize.sm + 2 : iconSize.md} color={c.fg} />}
          <RNText style={[styles.buttonText, compact && styles.buttonTextCompact, { color: c.fg }]} numberOfLines={1}>
            {title}
          </RNText>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = colors.text }: { icon: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <Ionicons name={icon} size={iconSize.lg - 2} color={color} />
    </Pressable>
  );
}

/** Botón flotante para la acción principal de una lista (alcance cómodo con el pulgar). */
export function Fab({ icon = 'add', onPress, label }: { icon?: IconName; onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, pressed && { backgroundColor: colors.brandPressed, transform: [{ scale: motion.pressedScale }] }]}
    >
      <Ionicons name={icon} size={iconSize.lg} color={colors.white} />
      <RNText style={styles.fabText}>{label}</RNText>
    </Pressable>
  );
}

// ---------- Indicadores ----------

/** Estado con punto + texto (el color nunca es el único indicador). */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]} accessibilityLabel={`Estado: ${label}`}>
      <View style={[styles.badgeDot, { backgroundColor: c.fg }]} />
      <RNText style={[styles.badgeText, { color: c.fg }]}>{label}</RNText>
    </View>
  );
}

/** Ícono dentro de un círculo suave (encabezados de lista y menús). */
export function IconBadge({ icon, tone = 'brand', size = 40 }: { icon: IconName; tone?: 'brand' | Tone; size?: number }) {
  const c = tone === 'brand' ? { bg: colors.brandSoft, fg: colors.brand } : toneColors[tone];
  return (
    <View style={[styles.iconBadge, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg }]} importantForAccessibility="no-hide-descendants">
      <Ionicons name={icon} size={size * 0.5} color={c.fg} />
    </View>
  );
}

/** Iniciales del cliente para reconocerlo rápido en listas. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View style={[styles.iconBadge, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.brandSoft }]} importantForAccessibility="no-hide-descendants">
      <RNText style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials || '·'}</RNText>
    </View>
  );
}

/**
 * Encabezado de pantallas de detalle: dato principal, estado, importe y acciones.
 * Evita repetir el título que ya muestra la barra superior.
 */
export function DetailHeader({
  overline,
  title,
  subtitle,
  badge,
  amount,
  amountLabel,
  children,
}: {
  overline?: string;
  title: string;
  subtitle?: string | null;
  badge?: ReactNode;
  amount?: string;
  amountLabel?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.detailHeader}>
      <Row style={styles.detailTop}>
        <View style={styles.flex}>
          {!!overline && <Text variant="overline">{overline}</Text>}
          <Text variant="title">{title}</Text>
          {subtitle ? <Text variant="muted">{subtitle}</Text> : null}
        </View>
        {badge}
      </Row>
      {amount !== undefined && (
        <View>
          {!!amountLabel && <Text variant="small">{amountLabel}</Text>}
          <Text variant="moneyLarge">{amount}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.brand} />
      <Text variant="muted">{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <IconBadge icon="cloud-offline-outline" tone="danger" size={64} />
      <Text variant="subtitle" style={styles.centerText}>
        No se pudo cargar
      </Text>
      <Text variant="muted" style={styles.centerText}>
        {message}
      </Text>
      {onRetry && <Button title="Reintentar" icon="refresh" variant="secondary" onPress={onRetry} />}
    </View>
  );
}

export function EmptyState({ icon = 'file-tray-outline', title, hint, action }: { icon?: IconName; title: string; hint?: string; action?: ReactNode }) {
  return (
    <View style={styles.center}>
      <IconBadge icon={icon} tone="neutral" size={64} />
      <Text variant="subtitle" style={styles.centerText}>
        {title}
      </Text>
      {!!hint && (
        <Text variant="muted" style={[styles.centerText, styles.hint]}>
          {hint}
        </Text>
      )}
      {action}
    </View>
  );
}

const BANNER_ICON: Record<Tone, IconName> = {
  info: 'information-circle-outline',
  warning: 'alert-circle-outline',
  danger: 'close-circle-outline',
  success: 'checkmark-circle-outline',
  neutral: 'information-circle-outline',
};

export function Banner({ tone = 'info', text }: { tone?: Tone; text: string }) {
  const c = toneColors[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]} accessibilityRole={tone === 'danger' ? 'alert' : undefined}>
      <Ionicons name={BANNER_ICON[tone]} size={iconSize.md} color={c.fg} />
      <Text style={[typography.muted, styles.flex, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  flex: { flex: 1 },
  scrollBottom: { paddingBottom: 112 },
  row: { flexDirection: 'row', alignItems: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: component.card.radius,
    padding: component.card.padding,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...elevation.sm,
  },
  cardPressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.995 }] },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
  sectionTitle: { justifyContent: 'space-between', marginTop: spacing.md, minHeight: 32 },
  kv: { justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: spacing.xs },
  kvLabel: { flexShrink: 0, marginRight: spacing.md },
  kvValue: { flex: 1, textAlign: 'right' },
  kvStacked: { gap: spacing.xxs, paddingVertical: spacing.xs },
  button: {
    minHeight: component.button.height,
    borderRadius: component.button.radius,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  buttonCompact: { minHeight: component.button.compactHeight, paddingHorizontal: spacing.md },
  buttonText: { ...typography.bodyStrong, fontSize: 15 },
  buttonTextCompact: { fontSize: 14 },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    minHeight: 56,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.brand,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    ...elevation.lg,
  },
  fabText: { ...typography.bodyStrong, color: colors.white },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { ...typography.label, fontSize: 12, lineHeight: 16 },
  iconBadge: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: typography.subtitle.fontFamily, color: colors.brand },
  detailHeader: { gap: spacing.md, paddingVertical: spacing.xs },
  detailTop: { alignItems: 'flex-start', gap: spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl, minHeight: 280 },
  centerText: { textAlign: 'center' },
  hint: { maxWidth: 320 },
  banner: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', padding: spacing.md, borderRadius: radius.md },
});

