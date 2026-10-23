import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { FlatList, FlatListProps, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { errorMessage } from '@/lib/api';
import { colors, radius, spacing, TOUCH } from '@/theme';
import { ErrorState, Loading, Row, Text } from './primitives';

/** Renglón de lista: título, subtítulo, valor a la derecha e insignia opcional. */
export function ListItem({
  title,
  subtitle,
  right,
  badge,
  onPress,
}: {
  title: string;
  subtitle?: string | null;
  right?: ReactNode;
  badge?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.brandSoft }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '600' }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {badge}
      </View>
      {right}
      {onPress && <Ionicons name="chevron-forward" size={18} color={colors.textSoft} />}
    </Pressable>
  );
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

/** Lista conectada a una consulta: maneja carga, error, vacío y "jalar para actualizar". */
export function QueryList<T extends { id: string }>({ query, renderItem, empty, header, ...rest }: QueryListProps<T>) {
  if (query.isLoading) return <>{header}<Loading /></>;
  if (query.isError) {
    return (
      <>
        {header}
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      </>
    );
  }
  return (
    <FlatList
      data={query.data ?? []}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => renderItem(item)}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListEmptyComponent={<>{empty}</>}
      contentContainerStyle={{ paddingBottom: 110 }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} colors={[colors.brand]} />
      }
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
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
      renderItem={({ item }) => {
        const active = item.value === value;
        return (
          <Pressable
            onPress={() => onChange(item.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.chip, active && { backgroundColor: colors.brandDark, borderColor: colors.brandDark }]}
          >
            <Text style={{ color: active ? colors.white : colors.text, fontWeight: '600', fontSize: 14 }}>
              {item.label}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}

export function StatTile({ label, value, hint, tone, onPress, icon }: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'brand' | 'warning' | 'neutral';
  onPress?: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const accent = tone === 'warning' ? colors.warning : tone === 'neutral' ? colors.textMuted : colors.brand;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'summary'}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
    >
      <Row gap={6}>
        {icon && <Ionicons name={icon} size={16} color={accent} />}
        <Text variant="muted" numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </Text>
      </Row>
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint && <Text variant="small">{hint}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: {
    minHeight: TOUCH + 16,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  chip: {
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
