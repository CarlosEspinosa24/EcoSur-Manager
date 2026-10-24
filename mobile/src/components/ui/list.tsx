import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { FlatList, FlatListProps, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { errorMessage } from '@/lib/api';
import { colors, component, elevation, iconSize, radius, spacing, TOUCH, typography } from '@/theme';
import { ContentWidth, ErrorState, IconName, Loading, Row, Text, useContentLayout } from './primitives';

/** Renglón de lista: elemento inicial (ícono/avatar), título, subtítulo, valor a la derecha e insignia. */
export function ListItem({
  title,
  subtitle,
  right,
  badge,
  leading,
  onPress,
  divider,
  accessibilityHint,
}: {
  title: string;
  subtitle?: string | null;
  right?: ReactNode;
  badge?: ReactNode;
  leading?: ReactNode;
  onPress?: () => void;
  /** Línea separadora inferior (para renglones agrupados dentro de una tarjeta). */
  divider?: boolean;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.item, divider && styles.itemDivider, pressed && styles.itemPressed]}
    >
      {leading}
      <View style={styles.itemBody}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {badge ? <View style={styles.itemBadge}>{badge}</View> : null}
      </View>
      {right}
      {onPress && <Ionicons name="chevron-forward" size={iconSize.sm + 2} color={colors.textSoft} />}
    </Pressable>
  );
}

/** Grupo de renglones con esquinas redondeadas (menús, historial, secciones de detalle). */
export function ListGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

interface QueryListProps<T> extends Omit<FlatListProps<T>, 'data' | 'renderItem'> {
  query: {
    data?: T[];
    isLoading: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
    isRefetching: boolean;
  };
  renderItem: (item: T) => React.ReactElement;
  empty: ReactNode;
  header?: React.ReactElement;
}

/**
 * Lista conectada a una consulta: maneja carga, error, vacío y "jalar para actualizar".
 * Los renglones se muestran como un grupo redondeado, centrado y con ancho máximo en tablet/escritorio.
 */
export function QueryList<T extends { id: string }>({ query, renderItem, empty, header, ...rest }: QueryListProps<T>) {
  const { gutter, maxWidth } = useContentLayout();
  const headerEl = header ? <ContentWidth>{header}</ContentWidth> : undefined;
  if (query.isLoading) return <>{headerEl}<Loading /></>;
  if (query.isError) {
    return (
      <>
        {headerEl}
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    );
  }
  const data = query.data ?? [];
  return (
    <FlatList
      data={data}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={headerEl}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: gutter }}>
          <View style={[styles.groupRow, { maxWidth: maxWidth - gutter * 2 }, index === 0 && styles.groupFirst, index === data.length - 1 && styles.groupLast]}>
            {renderItem(item)}
          </View>
        </View>
      )}
      ItemSeparatorComponent={() => (
        <View style={{ paddingHorizontal: gutter }}>
          <View style={[styles.separator, { maxWidth: maxWidth - gutter * 2 }]} />
        </View>
      )}
      // FlatList clona este elemento para agregarle onLayout y style: debe ser un View, no un Fragment.
      ListEmptyComponent={<View>{empty}</View>}
      contentContainerStyle={styles.listContent}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} colors={[colors.brand]} tintColor={colors.brand} />}
      keyboardShouldPersistTaps="handled"
      {...rest}
    />
  );
}

/** Chips horizontales para filtrar listas. */
export function FilterChips<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <FlatList
      horizontal
      data={options}
      keyExtractor={(o) => o.value}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
      renderItem={({ item }) => {
        const active = item.value === value;
        return (
          <Pressable
            onPress={() => onChange(item.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && !active && styles.chipPressed]}
          >
            {active && <Ionicons name="checkmark" size={14} color={colors.brand} />}
            <Text style={[typography.label, styles.chipText, { color: active ? colors.brand : colors.textMuted }]}>{item.label}</Text>
          </Pressable>
        );
      }}
    />
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone,
  onPress,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'brand' | 'warning' | 'neutral';
  onPress?: () => void;
  icon?: IconName;
}) {
  const accent = tone === 'warning' ? colors.warning : tone === 'neutral' ? colors.textMuted : colors.brand;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}
      style={({ pressed }) => [styles.tile, pressed && styles.itemPressed]}
    >
      <Row gap={6}>
        {!!icon && <Ionicons name={icon} size={iconSize.sm} color={accent} />}
        <Text variant="muted" style={styles.flex}>
          {label}
        </Text>
      </Row>
      <Text variant="money" style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!hint && <Text variant="small">{hint}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  item: {
    minHeight: TOUCH + 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  itemDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  itemPressed: { backgroundColor: colors.surfaceMuted },
  itemBody: { flex: 1, gap: 2 },
  itemBadge: { marginTop: spacing.xs },
  group: {
    backgroundColor: colors.surface,
    borderRadius: component.card.radius,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
    ...elevation.sm,
  },
  groupRow: {
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
    width: '100%',
    alignSelf: 'center',
  },
  groupFirst: { borderTopWidth: 1, borderTopLeftRadius: component.card.radius, borderTopRightRadius: component.card.radius },
  groupLast: { borderBottomWidth: 1, borderBottomLeftRadius: component.card.radius, borderBottomRightRadius: component.card.radius },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, alignSelf: 'center', width: '100%' },
  listContent: { paddingBottom: 112 },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
  chipPressed: { backgroundColor: colors.surfaceMuted },
  chipText: { fontSize: 14 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...elevation.sm,
  },
  tileValue: { fontSize: 20, lineHeight: 26 },
});
