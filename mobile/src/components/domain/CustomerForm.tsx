import { useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import { z } from 'zod';
import { Button, Card, FormText, Screen, SectionTitle } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { errorMessage, isApiError } from '@/lib/api';
import { nullIfEmpty, optionalEmail, optionalText, zodResolver } from '@/lib/forms';
import type { Customer } from '@/lib/types';

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(150),
  phone: optionalText(30).refine((v) => !v || /^[\d\s()+-]{7,}$/.test(v), 'Teléfono inválido'),
  email: optionalEmail,
  street: optionalText(200),
  neighborhood: optionalText(120),
  city: optionalText(120),
  state: optionalText(120),
  postalCode: optionalText(10).refine((v) => !v || /^\d{5}$/.test(v), 'C.P. de 5 dígitos'),
  locationReferences: optionalText(500),
  notes: optionalText(2000),
});
export type CustomerFormValues = z.infer<typeof customerSchema>;

/** Convierte el formulario al cuerpo que espera la API ('' → null). */
const toPayload = (v: CustomerFormValues) => ({
  name: v.name.trim(),
  phone: nullIfEmpty(v.phone),
  email: nullIfEmpty(v.email)?.toLowerCase() ?? null,
  street: nullIfEmpty(v.street),
  neighborhood: nullIfEmpty(v.neighborhood),
  city: nullIfEmpty(v.city),
  state: nullIfEmpty(v.state),
  postalCode: nullIfEmpty(v.postalCode),
  locationReferences: nullIfEmpty(v.locationReferences),
  notes: nullIfEmpty(v.notes),
});

export function CustomerForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<Customer>;
  submitLabel: string;
  onSubmit: (payload: ReturnType<typeof toPayload> & { allowDuplicate?: boolean }) => Promise<void>;
}) {
  const { control, handleSubmit, formState } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: initial?.name ?? '',
      phone: initial?.phone ?? '',
      email: initial?.email ?? '',
      street: initial?.street ?? '',
      neighborhood: initial?.neighborhood ?? '',
      city: initial?.city ?? '',
      state: initial?.state ?? '',
      postalCode: initial?.postalCode ?? '',
      locationReferences: initial?.locationReferences ?? '',
      notes: initial?.notes ?? '',
    },
  });

  const submit = handleSubmit(async (values) => {
    const payload = toPayload(values);
    try {
      await onSubmit(payload);
    } catch (e) {
      // El servidor avisa de un posible duplicado: el usuario decide si es otra persona.
      if (isApiError(e) && e.code === 'CUSTOMER_POSSIBLE_DUPLICATE') {
        const matches = (e.details as { name: string; phone: string | null }[] | undefined) ?? [];
        const list = matches.map((m) => `• ${m.name}${m.phone ? ` (${m.phone})` : ''}`).join('\n');
        Alert.alert('Posible cliente duplicado', `${e.message}\n\n${list}`, [
          { text: 'Revisar', style: 'cancel' },
          {
            text: 'Guardar de todos modos',
            onPress: () => void onSubmit({ ...payload, allowDuplicate: true }).catch((err) => showError(errorMessage(err))),
          },
        ]);
        return;
      }
      showError(errorMessage(e));
    }
  });

  return (
    <Screen>
      <Card>
        <FormText control={control} name="name" label="Nombre" required autoCapitalize="words" />
        <FormText control={control} name="phone" label="Teléfono" keyboardType="phone-pad" />
        <FormText control={control} name="email" label="Correo" keyboardType="email-address" autoCapitalize="none" />
      </Card>
      <SectionTitle>Domicilio (para instalaciones)</SectionTitle>
      <Card>
        <FormText control={control} name="street" label="Calle y número" />
        <FormText control={control} name="neighborhood" label="Colonia" />
        <FormText control={control} name="city" label="Municipio / ciudad" />
        <FormText control={control} name="state" label="Estado" />
        <FormText control={control} name="postalCode" label="Código postal" keyboardType="number-pad" maxLength={5} />
        <FormText control={control} name="locationReferences" label="Referencias de ubicación" multiline placeholder="Ej. portón verde, frente al parque" />
      </Card>
      <SectionTitle>Observaciones</SectionTitle>
      <Card>
        <FormText control={control} name="notes" label="Notas internas" multiline />
      </Card>
      <Button title={submitLabel} icon="save-outline" onPress={submit} loading={formState.isSubmitting} />
    </Screen>
  );
}
