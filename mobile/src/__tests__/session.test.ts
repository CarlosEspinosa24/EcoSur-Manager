/**
 * Sesión en el teléfono: restaurar al reabrir la app, cerrar sesión y renovar el token.
 * Sin red real: SecureStore y fetch se sustituyen por versiones en memoria.
 */
import { request } from '@/lib/api';
import { useSession } from '@/lib/session';

const mockStore = new Map<string, string>();
jest.mock('../lib/secure-storage', () => ({
  secureStorage: {
    get: async (k: string) => mockStore.get(k) ?? null,
    set: async (k: string, v: string) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock('../lib/config', () => ({ getApiUrl: () => 'http://192.168.1.50:3000/api/v1' }));

const USER = { id: 'u1', email: 'admin@ecosur.local', name: 'Admin', role: 'ADMIN' };
const json = (status: number, body: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  text: async () => JSON.stringify(body),
  json: async () => body,
});

type Handler = (path: string, init: RequestInit) => Promise<ReturnType<typeof json>>;
const fetchMock = jest.fn<ReturnType<Handler>, Parameters<Handler>>();
globalThis.fetch =((url: string, init: RequestInit) => fetchMock(url.replace('http://192.168.1.50:3000/api/v1', ''), init)) as unknown as typeof fetch;
const calls = (path: string) => fetchMock.mock.calls.filter(([p]) => p === path);
const bearer = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;

async function signedIn(access = 'access-old', refresh = 'refresh-old') {
  await useSession.getState().signIn({ accessToken: access, refreshToken: refresh }, USER);
}

beforeEach(async () => {
  mockStore.clear();
  fetchMock.mockReset();
  useSession.setState({ status: 'loading', user: null, accessToken: null, refreshToken: null, notice: null });
});

describe('restaurar y cerrar sesión', () => {
  it('al reabrir la app restaura la sesión guardada sin pedir la contraseña', async () => {
    await signedIn();
    useSession.setState({ status: 'loading', user: null, accessToken: null, refreshToken: null }); // app cerrada
    await useSession.getState().restore();
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', user: USER, accessToken: 'access-old', refreshToken: 'refresh-old' });
  });

  it('sin refresh token guardado (o con datos dañados) pide iniciar sesión', async () => {
    mockStore.set('ecosur.accessToken', 'solo-access');
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');

    mockStore.set('ecosur.refreshToken', 'r');
    mockStore.set('ecosur.user', '{dañado');
    await useSession.getState().restore();
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('cerrar sesión borra los tokens del teléfono', async () => {
    await signedIn();
    await useSession.getState().signOut();
    expect(mockStore.size).toBe(0);
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', accessToken: null, refreshToken: null, user: null });
  });
});

describe('renovación del token', () => {
  it('con el token vencido, renueva una vez, guarda los tokens nuevos y repite la solicitud', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path, init) => {
      if (path === '/auth/refresh') return json(200, { accessToken: 'access-new', refreshToken: 'refresh-new' });
      return bearer(init) === 'Bearer access-new' ? json(200, { ok: true }) : json(401, { code: 'UNAUTHORIZED' });
    });
    await expect(request('/customers')).resolves.toEqual({ ok: true });
    expect(calls('/auth/refresh')).toHaveLength(1);
    expect(JSON.parse(calls('/auth/refresh')[0][1].body as string)).toEqual({ refreshToken: 'refresh-old' });
    expect(mockStore.get('ecosur.refreshToken')).toBe('refresh-new'); // el refresh token rota: el viejo ya no sirve
    expect(useSession.getState().status).toBe('signedIn');
  });

  it('varias solicitudes vencidas a la vez comparten una sola renovación', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path, init) => {
      if (path === '/auth/refresh') {
        await new Promise((r) => setTimeout(r, 20));
        return json(200, { accessToken: 'access-new', refreshToken: 'refresh-new' });
      }
      return bearer(init) === 'Bearer access-new' ? json(200, { path }) : json(401, {});
    });
    const results = await Promise.all(['/customers', '/quotes', '/sales'].map((p) => request(p)));
    expect(results).toEqual([{ path: '/customers' }, { path: '/quotes' }, { path: '/sales' }]);
    // Dos renovaciones con el mismo refresh token harían que el servidor detecte reutilización y cierre la sesión.
    expect(calls('/auth/refresh')).toHaveLength(1);
  });

  it('si el servidor rechaza el refresh token, cierra la sesión con aviso', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(401, {}) : json(401, {})));
    await expect(request('/customers')).rejects.toMatchObject({ status: 401 });
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: 'Tu sesión expiró. Inicia sesión nuevamente.' });
    expect(mockStore.size).toBe(0);
  });

  // DEFECTO CONOCIDO (ver docs/TESTING.md, "Huecos y defectos"): refreshSession() no cierra la sesión si
  // la renovación falla por red o por un error del servidor, pero request() continúa con el 401 original
  // y llama a signOut(). Resultado: un corte de Wi‑Fi o un 503 justo al renovar saca al usuario.
  // `test.failing` pasa mientras el defecto exista; al corregirlo, convertirlo en `it`.
  test.failing('un corte de red al renovar no cierra la sesión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => {
      if (path === '/auth/refresh') throw new TypeError('Network request failed');
      return json(401, {});
    });
    await expect(request('/customers')).rejects.toBeDefined();
    expect(useSession.getState().status).toBe('signedIn');
  });

  test.failing('un error temporal del servidor (503) al renovar no cierra la sesión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(503, { code: 'DATABASE_UNAVAILABLE' }) : json(401, {})));
    await expect(request('/customers')).rejects.toBeDefined();
    expect(useSession.getState().status).toBe('signedIn');
  });
});
