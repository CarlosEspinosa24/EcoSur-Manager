import { useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button, Card, ChoiceChips, FormText, Screen, SectionTitle, Segmented, SelectField, Text } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { moneyText, nullIfEmpty, optionalText, zodResolver } from '@/lib/forms';
import { UNITS } from '@/lib/options';
import type { CatalogItem, Category } from '@/lib/types';

const months = optionalText(3).refine((v) => !v || /^\d{1,3}$/.test(v), 'Meses en número entero');

const schema = z.object({
  type: z.enum(['PRODUCT', 'SERVICE']),
  name: z.string().trim().min(2, 'Escribe el nombre').max(150),
  description: optionalText(2000),
  categoryId: z.string().optional(),
  brand: optionalText(80),
  model: optionalText(80),
  sku: optionalText(60),
  salePrice: moneyText,
  cost: z.string().trim().optional().refine((v) => !v || /^\d{1,10}(\.\d{1,2})?$/.test(v), 'Importe inválido'),
  unit: z.string().trim().min(1, 'Indica la unidad').max(30),
  status: z.enum(['ACTIVE', 'UNAVAILABLE', 'DISCONTINUED']),
  manufacturerWarrantyMonths: months,
  manufacturerWarrantyNotes: optionalText(1000),
  serviceWarrantyMonths: months,
  internalNotes: optionalText(2000),
});
type Values = z.infer<typeof schema>;

const intOrNull = (v?: string) => (v && v.trim() ? Number(v) : null);

export function CatalogForm({
  initial,
  submitLabel,
  onSubmit,
  footer,
}: {
  initial?: CatalogItem;
  submitLabel: string;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
  footer?: React.ReactNode;
}) {
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<Category[]>('/catalog/categories') });
  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: initial?.type ?? 'PRODUCT',
      name: initial?.name ?? '',
      description: initial?.description ?? '',
      categoryId: initial?.categoryId ?? undefined,
      brand: initial?.brand ?? '',
      model: initial?.model ?? '',
      sku: initial?.sku ?? '',
      salePrice: initial ? Number(initial.salePrice).toFixed(2) : '',
      cost: initial?.cost ? Number(initial.cost).toFixed(2) : '',
      unit: initial?.unit ?? 'pieza',
      status: initial?.status ?? 'ACTIVE',
      manufacturerWarrantyMonths: initial?.manufacturerWarrantyMonths?.toString() ?? '',
      manufacturerWarrantyNotes: initial?.manufacturerWarrantyNotes ?? '',
      serviceWarrantyMonths: initial?.serviceWarrantyMonths?.toString() ?? '',
      internalNotes: initial?.internalNotes ?? '',
    },
  });
  const type = useWatch({ control, name: 'type' });

  const submit = handleSubmit(async (v) => {
    try {
      await onSubmit({
        type: v.type,
        name: v.name.trim(),
        description: nullIfEmpty(v.description),
        categoryId: v.categoryId || null,
        brand: nullIfEmpty(v.brand),
        model: nullIfEmpty(v.model),
        sku: nullIfEmpty(v.sku),
        salePrice: v.salePrice.trim(),
        cost: nullIfEmpty(v.cost),
        unit: v.unit.trim(),
        status: v.status,
        manufacturerWarrantyMonths: intOrNull(v.manufacturerWarrantyMonths),
        manufacturerWarrantyNotes: nullIfEmpty(v.manufacturerWarrantyNotes),
        serviceWarrantyMonths: intOrNull(v.serviceWarrantyMonths),
        internalNotes: nullIfEmpty(v.internalNotes),
      });
    } catch (e) {
      showError(errorMessage(e));
    }
  });

  return (
    <Screen>
      <Card>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Segmented label="Tipo" value={field.value} onChange={field.onChange} options={[{ value: 'PRODUCT', label: 'Producto' }, { value: 'SERVICE', label: 'Servicio' }]} />
          )}
        />
        <FormText control={control} name="name" label="Nombre" required />
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => (
            <SelectField
              label="Categoría"
              value={field.value}
              onChange={field.onChange}
              options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
          )}
        />
        <FormText control={control} name="description" label="Descripción" multiline />
        {type === 'PRODUCT' && (
          <>
            <FormText control={control} name="brand" label="Marca" />
            <FormText control={control} name="model" label="Modelo" />
          </>
        )}
        <FormText control={control} name="sku" label="Clave interna (opcional)" autoCapitalize="characters" />
      </Card>

      <SectionTitle>Precio</SectionTitle>
      <Card>
        <FormText control={control} name="salePrice" label="Precio de venta" keyboardType="decimal-pad" required hint="Precio predeterminado. En cada cotización puedes usar un precio especial." />
        <Controller
          control={control}
          name="unit"
          render={({ field }) => (
            <ChoiceChips
              label="Unidad de medida"
              options={UNITS.includes(field.value) ? UNITS : [...UNITS, field.value]}
              selected={[field.value]}
              onToggle={field.onChange}
            />
          )}
        />
        <FormText control={control} name="cost" label="Costo interno (privado)" keyboardType="decimal-pad" hint="Nunca aparece en documentos ni en el catálogo público." />
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <SelectField
              label="Disponibilidad"
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'ACTIVE', label: 'Disponible' },
                { value: 'UNAVAILABLE', label: 'No disponible temporalmente' },
                { value: 'DISCONTINUED', label: 'Descontinuado (no se puede cotizar)' },
              ]}
            />
          )}
        />
      </Card>

      <SectionTitle>Garantías conocidas</SectionTitle>
      <Card>
        <Text variant="small">Captura solo información verificada. Si no se conoce, déjalo vacío.</Text>
        {type === 'PRODUCT' && (
          <>
            <FormText control={control} name="manufacturerWarrantyMonths" label="Garantía del fabricante (meses)" keyboardType="number-pad" />
            <FormText control={control} name="manufacturerWarrantyNotes" label="Condiciones del fabricante" multiline />
          </>
        )}
        <FormText control={control} name="serviceWarrantyMonths" label="Garantía de instalación / servicio (meses)" keyboardType="number-pad" />
      </Card>

      <SectionTitle>Notas internas</SectionTitle>
      <Card>
        <FormText control={control} name="internalNotes" label="Notas" multiline />
      </Card>

      <Button title={submitLabel} icon="save-outline" onPress={submit} loading={formState.isSubmitting} />
      {footer}
    </Screen>
  );
}
