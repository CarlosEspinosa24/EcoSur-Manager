import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { secureStorage } from './secure-storage';
import { ApiUrlSource, normalizeServerUrl, resolveApiUrl } from './server-url';

/**
 * Dirección de la API que usa toda la app (solicitudes, imágenes protegidas, PDF y CSV).
 *
 * - Web: la misma dirección de la página (web compilada servida por la API) o, con Metro, el puerto 3000.
 * - Android con Expo Go (desarrollo): la IP de la PC desde la que se cargó la app. Sin configurar nada.
 * - Android instalado (APK): la dirección que el usuario escribe en "Servidor" en la pantalla de inicio
 *   de sesión; se guarda en el teléfono. Al cambiar de red Wi‑Fi se edita ahí, sin recompilar.
 * - EXPO_PUBLIC_API_URL: dirección fija opcional de una compilación (p. ej. https://… en producción).
 *   "auto" o vacía = no fijar. Se incrusta en la app: NUNCA pongas secretos aquí.
 *
 * Reglas de validación y orden de prioridad: server-url.ts.
 */
const SERVER_KEY = 'ecosur.serverUrl';
const isWeb = Platform.OS === 'web';

function resolve(saved: string | null) {
  return resolveApiUrl({
    platform: Platform.OS,
    saved,
    configured: process.env.EXPO_PUBLIC_API_URL,
    hostUri: Constants.expoConfig?.hostUri,
    location: isWeb && typeof window !== 'undefined' ? window.location : null,
  });
}

interface ServerState {
  apiUrl: string;
  source: ApiUrlSource;
  /** Dirección que se usaría sin la guardada (para "Usar la automática"). */
  fallbackUrl: string;
  /** Lee la dirección guardada en el teléfono (se llama una vez al abrir la app). */
  load: () => Promise<void>;
  /** Guarda una dirección escrita por el usuario (ya probada). */
  save: (input: string) => Promise<void>;
  /** Olvida la dirección guardada y vuelve a la automática o la de la compilación. */
  reset: () => Promise<void>;
}

const initial = resolve(null);
if (initial.warning) console.warn(initial.warning);

export const useServer = create<ServerState>((set) => ({
  apiUrl: initial.url,
  source: initial.source,
  fallbackUrl: initial.url,

  load: async () => {
    if (isWeb) return; // la web siempre usa la dirección de la página
    let saved: string | null = null;
    try {
      saved = await secureStorage.get(SERVER_KEY);
    } catch {
      // sin almacenamiento disponible se usa la dirección automática
    }
    const r = resolve(saved);
    set({ apiUrl: r.url, source: r.source });
  },

  save: async (input) => {
    const n = normalizeServerUrl(input);
    if (!n.ok) throw new Error(n.error);
    await secureStorage.set(SERVER_KEY, n.url);
    set({ apiUrl: n.url, source: 'saved' });
  },

  reset: async () => {
    await secureStorage.remove(SERVER_KEY);
    const r = resolve(null);
    set({ apiUrl: r.url, source: r.source });
  },
}));

/** Dirección vigente de la API, para código fuera de componentes (sin "/" final). */
export const getApiUrl = () => useServer.getState().apiUrl;

/** Igual que getApiUrl, pero el componente se vuelve a dibujar si la dirección cambia. */
export const useApiUrl = () => useServer((s) => s.apiUrl);
