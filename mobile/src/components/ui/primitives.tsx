import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text as RNText,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, radius, spacing, Tone, toneColors, TOUCH } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------- Texto ----------

type Variant = 'title' | 'subtitle' | 'body' | 'muted' | 'small' | 'label' | 'money';

const variantStyle: Record<Variant, object> = {
  title: { fontSize: font.xl, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: font.lg, fontWeight: '600', color: colors.text },
  body: { fontSize: font.md, color: colors.text },
  muted: { fontSize: font.sm, color: colors.textMuted },
  small: { fontSize: font.xs, color: colors.textSoft },
  label: { fontSize: font.sm, fontWeight: '600', color: colors.textMuted },
  money: { fontSize: font.md, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
};

export function Text({ variant = 'body', style, ...props }: TextProps & { variant?: Variant }) {
  return <RNText {...props} style={[variantStyle[variant], style]} />;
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
}

export function Screen({ children, scroll = true, refreshing, onRefresh, padded = true, edges = [] }: ScreenProps) {
  const content = padded ? { padding: spacing.lg, gap: spacing.md } : undefined;
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[content, { paddingBottom: 96 }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[colors.brand]} />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}
        accessibilityRole="button"
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = spacing.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm }} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: spacing.sm }}>
      <Text variant="label" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {children}
      </Text>
      {action}
    </Row>
  );
}

/** Par etiqueta / valor para pantallas de detalle. */
export function KeyValue({ label, value, strong }: { label: string; value?: ReactNode; strong?: boolean }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 4 }}>
      <Text variant="muted" style={{ flexShrink: 0, marginRight: spacing.md }}>
        {label}
      </Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text variant={strong ? 'money' : 'body'} style={{ flex: 1, textAlign: 'right' }}>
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
}

const buttonColors: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.brand, fg: colors.white, border: colors.brand },
  secondary: { bg: colors.surface, fg: colors.brandDark, border: colors.border },
  danger: { bg: colors.surface, fg: colors.danger, border: colors.danger },
  ghost: { bg: 'transparent', fg: colors.brand, border: 'transparent' },
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style, compact }: ButtonProps) {
  const c = buttonColors[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        compact && { minHeight: 40, paddingHorizontal: spacing.md },
        { backgroundColor: c.bg, borderColor: c.border, opacity: inactive ? 0.55 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={c.fg} />}
          <RNText style={{ color: c.fg, fontSize: font.md, fontWeight: '600' }}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = colors.brandDark }: { icon: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.neutralSoft }]}
    >
      <Ionicons name={icon} size={22} color={color} />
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
      style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name={icon} size={24} color={colors.white} />
      <RNText style={{ color: colors.white, fontWeight: '700', fontSize: font.md }}>{label}</RNText>
    </Pressable>
  );
}

// ---------- Indicadores ----------

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const c = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <RNText style={{ color: c.fg, fontSize: font.xs, fontWeight: '700' }}>{label}</RNText>
    </View>
  );
}

export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.brand} />
      <Text variant="muted">{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={44} color={colors.danger} />
      <Text variant="body" style={{ textAlign: 'center' }}>
        {message}
      </Text>
      {onRetry && <Button title="Reintentar" icon="refresh" variant="secondary" onPress={onRetry} />}
    </View>
  );
}

export function EmptyState({ icon = 'file-tray-outline', title, hint, action }: { icon?: IconName; title: string; hint?: string; action?: ReactNode }) {
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={44} color={colors.textSoft} />
      <Text variant="subtitle" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {hint && (
        <Text variant="muted" style={{ textAlign: 'center' }}>
          {hint}
        </Text>
      )}
      {action}
    </View>
  );
}

export function Banner({ tone = 'info', text }: { tone?: Tone; text: string }) {
  const c = toneColors[tone];
  return (
    <View style={{ backgroundColor: c.bg, padding: spacing.md, borderRadius: radius.md }}>
      <Text style={{ color: c.fg, fontSize: font.sm }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  button: {
    minHeight: TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl, minHeight: 240 },
});
