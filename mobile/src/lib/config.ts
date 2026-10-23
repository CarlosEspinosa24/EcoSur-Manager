import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * URL base de la API.
 *
 * - EXPO_PUBLIC_API_URL con una URL (p. ej. https://api.midominio.mx/api/v1): se usa tal cual.
 *   Es lo que se configura para producción en eas.json.
 * - EXPO_PUBLIC_API_URL vacía o "auto" (desarrollo):
 *     · en el teléfono, la misma IP desde la que Expo Go cargó la app (la de tu PC) + puerto 3000;
 *     · en el navegador (versión web de prueba), el mismo host de la página + puerto 3000.
 *   Así no hay que editar nada al cambiar de Wi‑Fi.
 *
 * Las variables EXPO_PUBLIC_* se incrustan en la app: NUNCA pongas secretos aquí.
 */
const API_PORT = 3000;

function resolveApiUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();
  if (configured && configured !== 'auto') return configured.replace(/\/+$/, '');

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:${API_PORT}/api/v1`;
  }

  // hostUri = "172.16.1.140:8081" (servidor de Expo en tu PC)
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:${API_PORT}/api/v1`;
  return '';
}

export const API_URL = resolveApiUrl();

if (!API_URL) {
  console.warn('No se pudo determinar la URL de la API. Define EXPO_PUBLIC_API_URL en mobile/.env');
}
