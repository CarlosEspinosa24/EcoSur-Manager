/**
 * Dirección del servidor (API) de EcoSur Manager: validación, resolución y prueba de conexión.
 * Funciones puras (sin React Native) para poder probarlas con Jest.
 *
 * Orden de resolución:
 *  - Web: EXPO_PUBLIC_API_URL explícita › misma dirección de la página (web compilada servida por la API)
 *    › host de la página + puerto 3000 (web de desarrollo servida por Metro en el 8081).
 *  - Android/iOS: dirección guardada por el usuario › EXPO_PUBLIC_API_URL explícita (compilación)
 *    › IP desde la que Expo Go cargó la app (desarrollo) › ninguna (la app la pide en el login).
 */

export const DEFAULT_API_PORT = 3000;
export const METRO_PORT = 8081;
const API_PATH = '/api/v1';

export type NormalizeResult = { ok: true; url: string } | { ok: false; error: string };

/** ¿Es una dirección de la red local (donde se permite http:// sin cifrar)? */
export function isLocalNetworkHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home.arpa')) return true;
  if (!h.includes('.') && !h.includes(':')) return true; // nombre de equipo sin dominio (p. ej. "pc-oficina")
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  // IPv6: equipo propio, privadas (fc00::/7) y de enlace local (fe80::/10)
  return h === '::1' || /^f[cd][0-9a-f]{0,2}:/.test(h) || /^fe[89ab][0-9a-f]?:/.test(h);
}

/**
 * Convierte lo que escribe el usuario ("192.168.1.50", "http://192.168.1.50:3000/",
 * "https://ecosur.midominio.mx") en la URL base de la API (…/api/v1), o explica el problema.
 */
export function normalizeServerUrl(input: string): NormalizeResult {
  // Se analiza con una expresión regular y no con `URL`: la implementación de `URL` de React Native
  // en Android es incompleta (algunas propiedades no funcionan).
  const raw = input.trim();
  const invalid: NormalizeResult = { ok: false, error: 'La dirección no es válida. Ejemplo: 192.168.1.50:3000' };
  if (!raw) return { ok: false, error: 'Escribe la dirección del servidor. Ejemplo: 192.168.1.50:3000' };
  if (/\s/.test(raw)) return invalid;

  const scheme = raw.match(/^([a-z][a-z0-9+.-]*):\/\//i)?.[1]?.toLowerCase();
  if (scheme && scheme !== 'http' && scheme !== 'https') {
    return { ok: false, error: 'La dirección debe empezar con http:// o https://' };
  }
  const protocol = scheme ?? 'http';
  const rest = scheme ? raw.slice(scheme.length + 3) : raw;
  if (/[?#]/.test(rest)) return { ok: false, error: 'La dirección no debe incluir "?" ni "#".' };
  if (rest.split('/')[0].includes('@')) return { ok: false, error: 'La dirección no debe incluir usuario ni contraseña.' };

  const m = rest.match(/^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?(\/.*)?$/i);
  if (!m) return invalid;
  const hostname = m[1].toLowerCase();
  if (hostname.startsWith('.') || hostname.endsWith('.') || hostname.includes('..')) return invalid;
  if (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 65535)) return { ok: false, error: 'El puerto debe estar entre 1 y 65535.' };

  if (protocol === 'http' && !isLocalNetworkHost(hostname)) {
    return {
      ok: false,
      error: 'Por seguridad, http:// solo se permite en la red local (por ejemplo 192.168.x.x). Para un servidor en internet usa https://',
    };
  }
  // En la red local la API escucha en el puerto 3000; si no se indicó otro, se usa ese.
  const port = m[2] ?? (protocol === 'http' ? String(DEFAULT_API_PORT) : '');
  const path = (m[3] ?? '').replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
  return { ok: true, url: `${protocol}://${hostname}${port ? `:${port}` : ''}${path}${API_PATH}` };
}

/** Texto corto para mostrar al usuario: sin "http://" ni "/api/v1". */
export function displayServer(apiUrl: string): string {
  return apiUrl.replace(/\/api\/v1$/i, '').replace(/^http:\/\//i, '');
}

export type ApiUrlSource = 'saved' | 'build' | 'expo' | 'web' | 'none';

export interface ResolveInput {
  platform: string; // 'web' | 'android' | 'ios'
  saved?: string | null;
  configured?: string | null; // EXPO_PUBLIC_API_URL
  hostUri?: string | null; // Constants.expoConfig.hostUri (solo con Expo Go / desarrollo)
  location?: { protocol: string; hostname: string; port: string; origin: string } | null;
}

export interface ResolvedApiUrl {
  url: string;
  source: ApiUrlSource;
  /** Aviso si EXPO_PUBLIC_API_URL tiene un valor inválido (se ignora). */
  warning?: string;
}

export function resolveApiUrl({ platform, saved, configured, hostUri, location }: ResolveInput): ResolvedApiUrl {
  const explicit = (configured ?? '').trim();
  let warning: string | undefined;
  let build: string | null = null;
  if (explicit && explicit.toLowerCase() !== 'auto') {
    const n = normalizeServerUrl(explicit);
    if (n.ok) build = n.url;
    else warning = `EXPO_PUBLIC_API_URL no es válida y se ignora: ${n.error}`;
  }

  if (platform === 'web') {
    if (build) return { url: build, source: 'build', warning };
    if (location) {
      if (location.port !== String(METRO_PORT)) return { url: `${location.origin}${API_PATH}`, source: 'web', warning };
      return { url: `${location.protocol}//${location.hostname}:${DEFAULT_API_PORT}${API_PATH}`, source: 'web', warning };
    }
    return { url: '', source: 'none', warning };
  }

  if (saved) {
    const n = normalizeServerUrl(saved);
    if (n.ok) return { url: n.url, source: 'saved', warning };
  }
  if (build) return { url: build, source: 'build', warning };
  // Solo si Expo Go cargó la app por la red local. Con `expo start --tunnel` el host es un dominio
  // público (*.exp.direct) que reenvía Metro, no la API: la dirección se pide en el login.
  const host = hostUri?.split(':')[0];
  if (host && isLocalNetworkHost(host)) return { url: `http://${host}:${DEFAULT_API_PORT}${API_PATH}`, source: 'expo', warning };
  return { url: '', source: 'none', warning };
}

export type ServerCheck =
  | { ok: true }
  | { ok: false; reason: 'timeout' | 'network' | 'db-down' | 'not-ecosur' | 'http-error'; message: string };

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

/** Prueba la conexión con /health y traduce el resultado a un mensaje comprensible. */
export async function checkServer(apiUrl: string, fetchImpl: FetchLike = fetch as unknown as FetchLike, timeoutMs = 6000): Promise<ServerCheck> {
  const where = displayServer(apiUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${apiUrl}/health`, { signal: controller.signal });
    const text = await res.text();
    if (res.status === 503) {
      return { ok: false, reason: 'db-down', message: `El servidor ${where} responde, pero su base de datos no está disponible. En la PC, revisa que Docker Desktop esté abierto (npm run status).` };
    }
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      // no es JSON
    }
    if (res.ok && (body as { status?: string } | null)?.status === 'ok') return { ok: true };
    if (res.ok || res.status === 404) {
      return { ok: false, reason: 'not-ecosur', message: `En ${where} responde un programa que no es EcoSur Manager. Revisa la IP y el puerto (normalmente 3000).` };
    }
    return { ok: false, reason: 'http-error', message: `El servidor ${where} respondió con un error (${res.status}).` };
  } catch {
    if (controller.signal.aborted) {
      return { ok: false, reason: 'timeout', message: `El servidor ${where} no respondió. Comprueba que la PC esté encendida con "npm run local" abierto, que el teléfono esté en la misma Wi‑Fi y que el firewall de Windows permita el puerto 3000.` };
    }
    return { ok: false, reason: 'network', message: `No se pudo conectar con ${where}. Comprueba la dirección, que la PC tenga "npm run local" abierto y que el teléfono esté en la misma Wi‑Fi.` };
  } finally {
    clearTimeout(timer);
  }
}
