import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dateOnly, dateTime, toDateString } from '@/lib/format';
import { colors, component, elevation, radius, spacing, TOUCH, typography } from '@/theme';
import { Button, IconButton, Row, Text } from './primitives';
import { WebDateInput } from './WebDateInput';

// ---------- Campo de texto ----------

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  /** Campo de contraseña con botón de ojo para mostrar u ocultar. */
  secureToggle?: boolean;
}

/** Mensaje de error junto al campo, con ícono (no solo color) y anunciado al lector de pantalla. */
export function FieldError({ message }: { message: string }) {
  return (
    <Row gap={4} style={{ alignItems: 'flex-start' }}>
      <Ionicons name="alert-circle" size={14} color={colors.danger} style={{ marginTop: 1 }} />
      <Text style={[typography.small, { color: colors.danger, flex: 1 }]} accessibilityLiveRegion="polite">
        {message}
      </Text>
    </Row>
  );
}

export function TextField({ label, error, hint, required, style, multiline, secureToggle, onFocus, onBlur, ...props }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={styles.field}>
      {label ? (
        <Text variant="label">
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <View>
        <TextInput
          placeholderTextColor={colors.textSoft}
          accessibilityLabel={label || props.placeholder}
          accessibilityHint={error}
          multiline={multiline}
          secureTextEntry={secureToggle ? hidden : props.secureTextEntry}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            multiline && styles.inputMultiline,
            secureToggle && { paddingRight: 52 },
            focused && styles.inputFocused,
            error ? styles.inputError : null,
            props.editable === false && styles.inputReadOnly,
            style,
          ]}
          {...props}
        />
        {secureToggle && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            hitSlop={6}
            style={styles.eye}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {error ? <FieldError message={error} /> : hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  );
}

/** TextField conectado a React Hook Form. */
export function FormText<T extends FieldValues>({
  control,
  name,
  ...props
}: Omit<TextFieldProps, 'value' | 'onChangeText'> & { control: Control<T>; name: Path<T> }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          {...props}
          value={(field.value as string | undefined) ?? ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

// ---------- Selección ----------

export interface Option<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
}

/** Control segmentado para pocas opciones (2 a 4). */
export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: Option<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={{ gap: 4 }}>
      {!!label && <Text variant="label">{label}</Text>}
      <View style={styles.segmented}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[typography.label, { fontSize: 14, color: active ? colors.brand : colors.textMuted }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Lista desplegable en pantalla completa (cómoda en teléfonos). */
export function SelectField<V extends string>({
  label,
  options,
  value,
  onChange,
  placeholder = 'Seleccionar',
  error,
  required,
}: {
  label: string;
  options: Option<V>[];
  value: V | null | undefined;
  onChange: (v: V) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 4 }}>
      <Text variant="label">
        {label}
        {required ? ' *' : ''}
      </Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        style={[styles.input, styles.selector, error ? { borderColor: colors.danger } : null]}
      >
        <Text style={{ color: selected ? colors.text : colors.textSoft, flex: 1 }}>{selected?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {!!error && <FieldError message={error} />}
      <PickerModal
        visible={open}
        title={label}
        onClose={() => setOpen(false)}
        data={options}
        keyOf={(o) => o.value}
        renderItem={(o) => (
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text>{o.label}</Text>
              {!!o.hint && <Text variant="small">{o.hint}</Text>}
            </View>
            {o.value === value && <Ionicons name="checkmark" size={20} color={colors.brand} />}
          </Row>
        )}
        onSelect={(o) => {
          onChange(o.value);
          setOpen(false);
        }}
      />
    </View>
  );
}

/** Modal genérico con lista y búsqueda opcional (para elegir clientes, productos, etc.). */
export function PickerModal<T>({
  visible,
  title,
  onClose,
  data,
  keyOf,
  renderItem,
  onSelect,
  search,
  onSearch,
  footer,
  empty,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  data: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  onSelect: (item: T) => void;
  search?: string;
  onSearch?: (q: string) => void;
  footer?: React.ReactNode;
  empty?: React.ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Row style={{ padding: spacing.md, justifyContent: 'space-between' }}>
          <Text variant="subtitle">{title}</Text>
          <IconButton icon="close" label="Cerrar" onPress={onClose} />
        </Row>
        {onSearch && (
          <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
            <SearchBar value={search ?? ''} onChangeText={onSearch} autoFocus />
          </View>
        )}
        <FlatList
          data={data}
          keyExtractor={keyOf}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={empty ? <View style={{ padding: spacing.xl }}>{empty}</View> : undefined}
          ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onSelect(item)}
              style={({ pressed }) => [styles.pickerItem, pressed && { backgroundColor: colors.brandSoft }]}
              accessibilityRole="button"
            >
              {renderItem(item)}
            </Pressable>
          )}
        />
        {footer && <View style={{ padding: spacing.lg }}>{footer}</View>}
      </SafeAreaView>
    </Modal>
  );
}

export function SearchBar(props: TextInputProps) {
  return (
    <View style={[styles.input, styles.selector, { gap: spacing.sm }]}>
      <Ionicons name="search" size={18} color={colors.textMuted} />
      <TextInput
        placeholder="Buscar…"
        placeholderTextColor={colors.textSoft}
        returnKeyType="search"
        accessibilityLabel="Buscar"
        style={[typography.body, { flex: 1, color: colors.text, paddingVertical: 0 }]}
        {...props}
      />
      {props.value ? (
        <Pressable onPress={() => props.onChangeText?.('')} accessibilityLabel="Limpiar búsqueda" hitSlop={8}>
          <Ionicons name="close-circle" size={18} color={colors.textSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- Fechas ----------

/**
 * Campo de fecha. `mode="date"` trabaja con 'AAAA-MM-DD'; `mode="datetime"` con ISO 8601 (UTC).
 * En Android se usa el diálogo nativo (fecha y luego hora).
 */
export function DateField({
  label,
  value,
  onChange,
  mode = 'date',
  error,
  required,
  clearable,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  mode?: 'date' | 'datetime';
  error?: string;
  required?: boolean;
  clearable?: boolean;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const current = value ? (mode === 'date' ? new Date(`${value}T12:00:00`) : new Date(value)) : new Date();

  const emit = (d: Date) => onChange(mode === 'date' ? toDateString(d) : d.toISOString());

  const open = () => {
    if (Platform.OS !== 'android') return setIosOpen(true);
    DateTimePickerAndroid.open({
      value: current,
      mode: 'date',
      onChange: (event, picked) => {
        if (event.type !== 'set' || !picked) return;
        if (mode === 'date') return emit(picked);
        DateTimePickerAndroid.open({
          value: current,
          mode: 'time',
          is24Hour: false,
          onChange: (e2, time) => {
            if (e2.type !== 'set' || !time) return;
            const d = new Date(picked);
            d.setHours(time.getHours(), time.getMinutes(), 0, 0);
            emit(d);
          },
        });
      },
    });
  };

  if (Platform.OS === 'web') {
    return (
      <View style={{ gap: 4 }}>
        <Text variant="label">
          {label}
          {required ? ' *' : ''}
        </Text>
        <WebDateInput label={label} value={value} onChange={onChange} mode={mode} />
        {!!error && <FieldError message={error} />}
      </View>
    );
  }

  return (
    <View style={{ gap: 4 }}>
      <Text variant="label">
        {label}
        {required ? ' *' : ''}
      </Text>
      <Row>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? 'cambiar' : 'elegir'} fecha`}
          style={[styles.input, styles.selector, { flex: 1 }, error ? { borderColor: colors.danger } : null]}
        >
          <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
          <Text style={{ flex: 1, marginLeft: spacing.sm, color: value ? colors.text : colors.textSoft }}>
            {value ? (mode === 'date' ? dateOnly(value) : dateTime(value)) : 'Elegir fecha'}
          </Text>
        </Pressable>
        {clearable && value ? <IconButton icon="close" label="Quitar fecha" onPress={() => onChange(null)} /> : null}
      </Row>
      {!!error && <FieldError message={error} />}
      {iosOpen && (
        <View>
          <DateTimePicker
            value={current}
            mode={mode === 'date' ? 'date' : 'datetime'}
            display="inline"
            onChange={(_, d) => d && emit(d)}
          />
          <Button title="Listo" onPress={() => setIosOpen(false)} />
        </View>
      )}
    </View>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: TOUCH }}>
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
        {!!hint && <Text variant="small">{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.brand, false: colors.border }}
        thumbColor={colors.white}
        accessibilityLabel={label}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: {
    minHeight: component.input.height,
    backgroundColor: colors.surface,
    borderWidth: component.input.borderWidth,
    borderColor: colors.border,
    borderRadius: component.input.radius,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.text,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: spacing.md, paddingBottom: spacing.md },
  // Foco visible: borde verde más grueso (sin mover el contenido: se compensa el padding).
  inputFocused: { borderColor: colors.focus, borderWidth: component.input.focusBorderWidth, paddingHorizontal: spacing.md - 1 },
  inputError: { borderColor: colors.danger },
  inputReadOnly: { backgroundColor: colors.surfaceMuted, color: colors.textMuted },
  eye: { position: 'absolute', right: 4, top: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  selector: { flexDirection: 'row', alignItems: 'center' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  segmentActive: { backgroundColor: colors.surface, ...elevation.sm },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pickerItem: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: TOUCH, justifyContent: 'center', backgroundColor: colors.surface },
});

/**
 * Opciones en "chips" que se eligen tocando (en lugar de escribir texto libre).
 * - single: una sola opción (p. ej. unidad de medida).
 * - multiple: varias (p. ej. datos de la instalación).
 */
export function ChoiceChips({
  label,
  options,
  selected,
  onToggle,
  hint,
}: {
  label?: string;
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
  hint?: string;
}) {
  if (!options.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {!!label && <Text variant="label">{label}</Text>}
      <View style={styles.chipWrap}>
        {options.map((o) => {
          const active = selected.includes(o);
          return (
            <Pressable
              key={o}
              onPress={() => onToggle(o)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              style={[styles.chip, active && { backgroundColor: colors.brand, borderColor: colors.brand }]}
            >
              {active && <Ionicons name="checkmark" size={14} color={colors.white} />}
              <Text style={[typography.label, { fontSize: 14, color: active ? colors.white : colors.text }]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
      {!!hint && <Text variant="small">{hint}</Text>}
    </View>
  );
}

/** Editor de una lista de opciones: chips con ✕ para quitar y un campo para agregar. */
export function OptionListEditor({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  hint?: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (t && !value.includes(t)) onChange([...value, t]);
    setDraft('');
  };
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <View style={styles.chipWrap}>
        {value.length === 0 && <Text variant="small">Sin opciones.</Text>}
        {value.map((o) => (
          <Pressable
            key={o}
            onPress={() => onChange(value.filter((x) => x !== o))}
            accessibilityRole="button"
            accessibilityLabel={`Quitar opción ${o}`}
            style={styles.chip}
          >
            <Text style={[typography.muted, { color: colors.text }]}>{o}</Text>
            <Ionicons name="close" size={14} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField label="" value={draft} onChangeText={setDraft} placeholder={placeholder ?? 'Nueva opción'} onSubmitEditing={add} returnKeyType="done" />
        </View>
        <Button compact title="Agregar" icon="add" onPress={add} disabled={!draft.trim()} />
      </Row>
      {!!hint && <Text variant="small">{hint}</Text>}
    </View>
  );
}
