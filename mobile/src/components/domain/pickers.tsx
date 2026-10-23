import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, EmptyState, Loading, PickerModal, Row, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { ITEM_STATUS, ITEM_TYPE } from '@/lib/labels';
import { useDebounced } from '@/lib/queries';
import type { CatalogItem, Customer, Paginated } from '@/lib/types';
import { colors, font, radius, spacing, TOUCH } from '@/theme';

/** Campo que abre un buscador de clientes activos. */
export function CustomerPicker({
  value,
  onChange,
  error,
  disabled,
}: {
  value: { id: string; name: string } | null;
  onChange: (c: Customer) => void;
  error?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const query = useQuery({
    queryKey: ['customers', 'picker', q],
    queryFn: () => api.get<Paginated<Customer>>('/customers', { q, pageSize: 30, status: 'active' }),
    enabled: open,
  });

  return (
    <View style={{ gap: 4 }}>
      <Text variant="label">Cliente *</Text>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Cliente: ${value?.name ?? 'elegir'}`}
        style={[styles.field, error ? { borderColor: colors.danger } : null, disabled && { opacity: 0.6 }]}
      >
        <Ionicons name="person-outline" size={18} color={colors.textMuted} />
        <Text style={{ flex: 1, color: value ? colors.text : colors.textSoft }}>{value?.name ?? 'Elegir cliente'}</Text>
        {!disabled && <Ionicons name="chevron-down" size={18} color={colors.textMuted} />}
      </Pressable>
      {error && <Text style={{ color: colors.danger, fontSize: font.xs }}>{error}</Text>}
      <PickerModal
        visible={open}
        title="Elegir cliente"
        onClose={() => setOpen(false)}
        search={search}
        onSearch={setSearch}
        data={query.data?.items ?? []}
        keyOf={(c) => c.id}
        empty={query.isLoading ? <Loading /> : <EmptyState icon="people-outline" title="Sin resultados" hint="Registra al cliente desde la pestaña Clientes." />}
        renderItem={(c) => (
          <View>
            <Text style={{ fontWeight: '600' }}>{c.name}</Text>
            <Text variant="small">{[c.phone, c.email].filter(Boolean).join(' · ')}</Text>
          </View>
        )}
        onSelect={(c) => {
          onChange(c);
          setOpen(false);
        }}
      />
    </View>
  );
}

/** Buscador de productos y servicios del catálogo (solo los que se pueden cotizar). */
export function CatalogPickerModal({
  visible,
  onClose,
  onSelect,
  onCustom,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (item: CatalogItem) => void;
  onCustom?: () => void;
}) {
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const query = useQuery({
    queryKey: ['catalog', 'picker', q],
    queryFn: () => api.get<Paginated<CatalogItem>>('/catalog/items', { q, pageSize: 40, status: 'ACTIVE' }),
    enabled: visible,
  });

  return (
    <PickerModal
      visible={visible}
      title="Agregar concepto"
      onClose={onClose}
      search={search}
      onSearch={setSearch}
      data={query.data?.items ?? []}
      keyOf={(i) => i.id}
      empty={query.isLoading ? <Loading /> : <EmptyState icon="pricetags-outline" title="Sin resultados" hint="Puedes agregar un concepto personalizado." />}
      renderItem={(i) => (
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600' }}>{i.name}</Text>
            <Text variant="small">
              {[ITEM_TYPE[i.type], i.brand, i.model, i.unit].filter(Boolean).join(' · ')}
            </Text>
            {i.status !== 'ACTIVE' && <Badge label={ITEM_STATUS[i.status].label} tone={ITEM_STATUS[i.status].tone} />}
          </View>
          <Text variant="money">{money(i.salePrice)}</Text>
        </Row>
      )}
      onSelect={(i) => {
        onSelect(i);
        setSearch('');
      }}
      footer={
        onCustom ? (
          <Pressable onPress={onCustom} style={styles.custom} accessibilityRole="button">
            <Ionicons name="create-outline" size={20} color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: '700' }}>Concepto personalizado</Text>
          </Pressable>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: TOUCH,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  custom: {
    minHeight: TOUCH,
    borderWidth: 1,
    borderColor: colors.brand,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
