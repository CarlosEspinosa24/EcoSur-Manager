import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorState } from '@/components/ui';
import { ToastHost } from '@/components/ui/Toast';
import { useServer } from '@/lib/config';
import { queryClient } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync();

/** Si una pantalla falla al dibujarse, se muestra este aviso en lugar de cerrar la app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error(error);
  return (
    <SafeAreaProvider>
      <ErrorState
        message="Algo salió mal al mostrar esta pantalla. Tus datos están a salvo en el servidor."
        onRetry={() => void retry()}
      />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const status = useSession((s) => s.status);
  const restore = useSession((s) => s.restore);
  const loadServer = useServer((s) => s.load);
  // Si las fuentes fallan (p. ej. sin red en web), se usa la fuente del sistema.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const ready = status !== 'loading' && (fontsLoaded || !!fontError);

  useEffect(() => {
    // Primero la dirección del servidor guardada en el teléfono; después, la sesión.
    void loadServer().then(restore);
  }, [loadServer, restore]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
    // Al cerrar sesión se borra la caché para no mostrar datos del usuario anterior.
    if (status === 'signedOut') queryClient.clear();
  }, [ready, status]);

  if (!ready) return null;
  const signedIn = status === 'signedIn';

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={signedIn ? 'dark' : 'light'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          {/* Rutas privadas: sin sesión redirigen al login. */}
          <Stack.Protected guard={signedIn} redirectTo="/login">
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn} redirectTo="/">
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
        <ToastHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
