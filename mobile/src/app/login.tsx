import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import { ServerSettings } from '@/components/domain/ServerSettings';
import { Banner, Button, FormText, Text } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { zodResolver } from '@/lib/forms';
import { SessionUser, useSession } from '@/lib/session';
import { colors, elevation, radius, spacing, typography } from '@/theme';

const schema = z.object({
  email: z.string().trim().min(1, 'Ingresa tu correo').email('Correo inválido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});
type Form = z.infer<typeof schema>;

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export default function LoginScreen() {
  const signIn = useSession((s) => s.signIn);
  const notice = useSession((s) => s.notice);
  const clearNotice = useSession((s) => s.clearNotice);
  const [error, setError] = useState<string | null>(null);

  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    clearNotice();
    try {
      const res = await api.post<LoginResponse>('/auth/login', {
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      await signIn({ accessToken: res.accessToken, refreshToken: res.refreshToken }, res.user);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Ionicons name="leaf" size={32} color={colors.white} />
            </View>
            <Text style={styles.title}>EcoSur Manager</Text>
            <Text style={styles.subtitle}>Aires acondicionados y paneles solares</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text variant="title">Iniciar sesión</Text>
              <Text variant="muted">Ingresa con tu cuenta de administrador.</Text>
            </View>
            {/* En la web la API está en la misma dirección de la página; en el teléfono se elige el servidor. */}
            {Platform.OS !== 'web' && <ServerSettings />}
            {!!notice && <Banner tone="warning" text={notice} />}
            {!!error && <Banner tone="danger" text={error} />}
            <FormText
              control={control}
              name="email"
              label="Correo"
              placeholder="tu@correo.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="username"
              returnKeyType="next"
            />
            <FormText
              control={control}
              name="password"
              label="Contraseña"
              secureToggle
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void onSubmit()}
            />
            <Button title="Entrar" icon="log-in-outline" onPress={onSubmit} loading={formState.isSubmitting} />
            <Text variant="small" style={styles.footnote}>
              Acceso exclusivo para administradores autorizados. Si olvidaste tu contraseña, el
              responsable técnico puede restablecerla desde el servidor.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.brandDark },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.xl, width: '100%', maxWidth: 440, alignSelf: 'center' },
  brand: { alignItems: 'center', gap: spacing.sm },
  logo: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.md,
  },
  title: { ...typography.display, color: colors.textOnBrand },
  subtitle: { ...typography.muted, color: colors.textOnBrandMuted },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg, ...elevation.lg },
  cardHead: { gap: spacing.xs },
  footnote: { textAlign: 'center' },
});
