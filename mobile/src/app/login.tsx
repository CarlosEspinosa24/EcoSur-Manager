import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import { Banner, Button, FormText, Text } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { zodResolver } from '@/lib/forms';
import { SessionUser, useSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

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
  const [showPassword, setShowPassword] = useState(false);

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
              <Ionicons name="leaf" size={36} color={colors.white} />
            </View>
            <Text style={styles.title}>EcoSur Manager</Text>
            <Text style={styles.subtitle}>Aires acondicionados y paneles solares</Text>
          </View>

          <View style={styles.card}>
            <Text variant="subtitle">Iniciar sesión</Text>
            {notice && <Banner tone="warning" text={notice} />}
            {error && <Banner tone="danger" text={error} />}
            <FormText
              control={control}
              name="email"
              label="Correo"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="username"
            />
            <View>
              <FormText
                control={control}
                name="password"
                label="Contraseña"
                secureTextEntry={!showPassword}
                autoComplete="password"
                textContentType="password"
                onSubmitEditing={() => void onSubmit()}
              />
              <Button
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                variant="ghost"
                compact
                onPress={() => setShowPassword((v) => !v)}
                style={{ alignSelf: 'flex-start' }}
              />
            </View>
            <Button title="Entrar" icon="log-in-outline" onPress={onSubmit} loading={formState.isSubmitting} />
            <Text variant="small" style={{ textAlign: 'center' }}>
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
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.xl },
  brand: { alignItems: 'center', gap: spacing.sm },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.white, fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#B7D7C2', fontSize: 15 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
});
