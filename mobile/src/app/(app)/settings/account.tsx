import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import { z } from 'zod';
import { Button, Card, FormText, KeyValue, Screen, SectionTitle } from '@/components/ui';
import { showError } from '@/components/ui/dialogs';
import { api, errorMessage } from '@/lib/api';
import { zodResolver } from '@/lib/forms';
import { useSession } from '@/lib/session';

// Misma política que el servidor (que es quien la hace cumplir).
const schema = z
  .object({
    currentPassword: z.string().min(1, 'Escribe tu contraseña actual'),
    newPassword: z
      .string()
      .regex(/^(?=.*[A-Za-z])(?=.*\d).{10,128}$/, 'Mínimo 10 caracteres, con letras y números'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'No coincide con la nueva contraseña' });
type Form = z.infer<typeof schema>;

export default function AccountScreen() {
  const user = useSession((s) => s.user);
  const { control, handleSubmit, formState, reset } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const submit = handleSubmit(async (v) => {
    try {
      await api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword });
      reset();
      Alert.alert('Contraseña actualizada', 'Se cerraron las sesiones abiertas en otros dispositivos.', [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      showError(errorMessage(e));
    }
  });

  return (
    <Screen>
      <Card>
        <KeyValue label="Nombre" value={user?.name} />
        <KeyValue label="Correo" value={user?.email} />
      </Card>
      <SectionTitle>Cambiar contraseña</SectionTitle>
      <Card>
        <FormText control={control} name="currentPassword" label="Contraseña actual" secureTextEntry autoComplete="password" />
        <FormText control={control} name="newPassword" label="Nueva contraseña" secureTextEntry autoComplete="new-password" hint="Mínimo 10 caracteres, con letras y números." />
        <FormText control={control} name="confirmPassword" label="Confirmar nueva contraseña" secureTextEntry autoComplete="new-password" />
        <Button title="Cambiar contraseña" icon="key-outline" onPress={submit} loading={formState.isSubmitting} />
      </Card>
    </Screen>
  );
}
