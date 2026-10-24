import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { EmptyState, Loading, PickerModal, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useDebounced } from '@/lib/queries';
import type { Customer, Paginated } from '@/lib/types';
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
      <Text variant="label">
        Cliente<Text style={{ color: colors.danger }}> *</Text>
      </Text>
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
      {!!error && <Text style={{ color: colors.danger, fontSize: font.xs }}>{error}</Text>}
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
});
