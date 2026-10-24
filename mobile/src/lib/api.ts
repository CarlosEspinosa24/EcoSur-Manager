import { Platform } from 'react-native';
import { getApiUrl } from './config';
import { displayServer } from './server-url';
import { Tokens, useSession } from './session';

/** Error de la API con el código estable que envía el backend (p. ej. QUOTE_NOT_EDITABLE). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** Mensaje legible para mostrar al usuario. */
export function errorMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.code === 'VALIDATION_ERROR' && Array.isArray(e.details) && e.details.length) {
      return `${e.message}\n• ${(e.details as string[]).join('\n• ')}`;
    }
    return e.message;
  }
  return 'Ocurrió un error inesperado.';
}

/** Sin respuesta del servidor: en el teléfono se indica a qué dirección se intentó llegar. */
function networkError(apiUrl: string, timedOut: boolean): ApiError {
  if (Platform.OS === 'web') {
    return new ApiError(0, 'NETWORK_ERROR', 'No hay conexión con el servidor. Comprueba que EcoSur Manager siga abierto en la PC e inténtalo de nuevo.');
  }
  const where = displayServer(apiUrl);
  return new ApiError(
    0,
    'NETWORK_ERROR',
    `${timedOut ? 'El servidor no respondió a tiempo' : 'No hay conexión con el servidor'} (${where}). ` +
      'Comprueba que la PC tenga EcoSur Manager abierto y que el teléfono esté en la misma Wi‑Fi. ' +
      'Si la IP de la PC cambió, actualízala en "Servidor" en la pantalla de inicio de sesión.',
  );
}

const NO_SERVER = new ApiError(
  0,
  'SERVER_NOT_CONFIGURED',
  'Falta configurar la dirección del servidor. Escríbela en "Servidor" en la pantalla de inicio de sesión.',
);

/** Tiempo máximo de espera: en la Wi‑Fi, una IP equivocada puede tardar minutos en fallar. */
const TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 120_000;

/** fetch contra la API vigente, con tiempo límite y errores de red comprensibles. */
export async function apiFetch(path: string, init: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const apiUrl = getApiUrl();
  if (!apiUrl) throw NO_SERVER;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${apiUrl}${path}`, { ...init, signal: controller.signal });
  } catch {
    throw networkError(apiUrl, controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
}

let refreshing: Promise<boolean> | null = null;

/**
 * Renueva la sesión con el refresh token. Si varias solicitudes fallan a la vez
 * por token expirado, comparten una sola renovación (single-flight).
 */
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const { refreshToken, setTokens, signOut } = useSession.getState();
    if (!refreshToken) return false;
    try {
      const res = await apiFetch('/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401) await signOut('Tu sesión expiró. Inicia sesión nuevamente.');
        return false;
      }
      const tokens = (await res.json()) as Tokens;
      await setTokens({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      return true;
    } catch {
      return false; // sin red: no cerramos sesión, solo falla esta solicitud
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export function buildQuery(params?: Query) {
  if (!params) return '';
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `?${qs}` : '';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** FormData para subir archivos. */
  form?: FormData;
}

export async function request<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const { accessToken } = useSession.getState();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await apiFetch(
    `${path}${buildQuery(opts.query)}`,
    {
      method: opts.method ?? 'GET',
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    },
    opts.form ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS,
  );

  if (res.status === 401 && !retried && !path.startsWith('/auth/login')) {
    if (await refreshSession()) return request<T>(path, opts, true);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data: unknown = text ? safeJson(text) : undefined;

  if (!res.ok) {
    const body = (data ?? {}) as { code?: string; message?: string; details?: unknown };
    if (res.status === 401 && !path.startsWith('/auth/login')) {
      await useSession.getState().signOut('Tu sesión expiró. Inicia sesión nuevamente.');
    }
    throw new ApiError(
      res.status,
      body.code ?? 'ERROR',
      body.message ?? `Error del servidor (${res.status}).`,
      body.details,
    );
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ?? {} }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', form }),
};

/** Asegura un access token vigente (para descargas que no pasan por `request`). */
export async function freshAccessToken(): Promise<string | null> {
  try {
    await request('/auth/me');
  } catch {
    // request ya intentó renovar; si falla, se devuelve lo que haya
  }
  return useSession.getState().accessToken;
}
