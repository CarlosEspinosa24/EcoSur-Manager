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

/** La sesión sigue intacta: mismos tokens en memoria y en el teléfono, sin aviso de sesión expirada. */
function expectSessionKept() {
  expect(useSession.getState()).toMatchObject({ status: 'signedIn', accessToken: 'access-old', refreshToken: 'refresh-old', notice: null });
  expect(mockStore.get('ecosur.refreshToken')).toBe('refresh-old');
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

  it('si el servidor rechaza el refresh token (401), cierra la sesión con aviso y no reintenta', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(401, { code: 'REFRESH_INVALID' }) : json(401, {})));
    await expect(request('/customers')).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', notice: 'Tu sesión expiró. Inicia sesión nuevamente.' });
    expect(mockStore.size).toBe(0);
    expect(calls('/auth/refresh')).toHaveLength(1);
    expect(calls('/customers')).toHaveLength(1);
  });

  it.each([400, 403])('un refresh token que el servidor nunca aceptará (%i) también cierra la sesión', async (status) => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(status, {}) : json(401, {})));
    await expect(request('/customers')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('sin refresh token guardado, un 401 cierra la sesión sin llamar a la renovación', async () => {
    useSession.setState({ status: 'signedIn', user: USER, accessToken: 'a', refreshToken: null });
    fetchMock.mockImplementation(async () => json(401, {}));
    await expect(request('/customers')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(calls('/auth/refresh')).toHaveLength(0);
    expect(useSession.getState().status).toBe('signedOut');

    // Tras volver a iniciar sesión, el siguiente 401 debe renovar de verdad (no reutilizar el resultado anterior).
    await signedIn();
    fetchMock.mockImplementation(async (path, init) => {
      if (path === '/auth/refresh') return json(200, { accessToken: 'access-new', refreshToken: 'refresh-new' });
      return bearer(init) === 'Bearer access-new' ? json(200, { ok: true }) : json(401, {});
    });
    await expect(request('/customers')).resolves.toEqual({ ok: true });
    expect(calls('/auth/refresh')).toHaveLength(1);
  });

  it('un corte de red al renovar no cierra la sesión y muestra el error de conexión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => {
      if (path === '/auth/refresh') throw new TypeError('Network request failed');
      return json(401, {});
    });
    await expect(request('/customers')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expectSessionKept();
  });

  it('al volver la red, la siguiente solicitud renueva y funciona', async () => {
    await signedIn();
    let online = false;
    fetchMock.mockImplementation(async (path, init) => {
      if (path === '/auth/refresh') {
        if (!online) throw new TypeError('Network request failed');
        return json(200, { accessToken: 'access-new', refreshToken: 'refresh-new' });
      }
      return bearer(init) === 'Bearer access-new' ? json(200, { ok: true }) : json(401, {});
    });
    await expect(request('/customers')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    online = true;
    await expect(request('/customers')).resolves.toEqual({ ok: true });
    expect(useSession.getState().status).toBe('signedIn');
  });

  it.each([500, 502, 503, 504, 429])('un error temporal del servidor (%i) al renovar no cierra la sesión', async (status) => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(status, { code: 'X' }) : json(401, {})));
    await expect(request('/customers')).rejects.toMatchObject({ status, code: 'SESSION_REFRESH_UNAVAILABLE' });
    expectSessionKept();
  });

  it('una respuesta de renovación ilegible no cierra la sesión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => (path === '/auth/refresh' ? json(200, { accessToken: 'solo-uno' }) : json(401, {})));
    await expect(request('/customers')).rejects.toMatchObject({ code: 'SESSION_REFRESH_UNAVAILABLE' });
    expectSessionKept();
  });

  it('si la renovación tarda más del tiempo límite, no cierra la sesión', async () => {
    jest.useFakeTimers();
    try {
      await signedIn();
      fetchMock.mockImplementation((path, init) => {
        if (path !== '/auth/refresh') return Promise.resolve(json(401, {}));
        return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
      });
      const pending = expect(request('/customers')).rejects.toMatchObject({ code: 'NETWORK_ERROR', message: expect.stringContaining('no respondió a tiempo') });
      await jest.advanceTimersByTimeAsync(30_000);
      await pending;
      expectSessionKept();
    } finally {
      jest.useRealTimers();
    }
  });

  it('varias solicitudes vencidas sin red comparten un solo intento y ninguna cierra la sesión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) => {
      if (path === '/auth/refresh') {
        await new Promise((r) => setTimeout(r, 20));
        throw new TypeError('Network request failed');
      }
      return json(401, {});
    });
    const results = await Promise.allSettled(['/customers', '/quotes', '/sales'].map((p) => request(p)));
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(calls('/auth/refresh')).toHaveLength(1);
    expectSessionKept();
  });

  it('sin bucles: si el token recién renovado también recibe 401, renueva una sola vez y cierra la sesión', async () => {
    await signedIn();
    fetchMock.mockImplementation(async (path) =>
      path === '/auth/refresh' ? json(200, { accessToken: 'access-new', refreshToken: 'refresh-new' }) : json(401, {}),
    );
    await expect(request('/customers')).rejects.toMatchObject({ status: 401 });
    expect(calls('/auth/refresh')).toHaveLength(1);
    expect(calls('/customers')).toHaveLength(2); // original + un único reintento
    expect(useSession.getState().status).toBe('signedOut');
  });
});

describe('otras respuestas (sin renovación)', () => {
  it.each([
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'QUOTE_NOT_EDITABLE'],
    [500, 'INTERNAL_ERROR'],
    [503, 'DATABASE_UNAVAILABLE'],
  ])('un %i de una solicitud normal se muestra como error, sin renovar ni cerrar sesión', async (status, code) => {
    await signedIn();
    fetchMock.mockImplementation(async () => json(status, { code, message: `Mensaje ${code}` }));
    await expect(request('/quotes/1')).rejects.toMatchObject({ status, code, message: `Mensaje ${code}` });
    expect(calls('/auth/refresh')).toHaveLength(0);
    expectSessionKept();
  });

  it('una contraseña incorrecta en el login (401) no intenta renovar ni cierra nada', async () => {
    fetchMock.mockImplementation(async () => json(401, { code: 'INVALID_CREDENTIALS', message: 'Correo o contraseña incorrectos.' }));
    await expect(request('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(calls('/auth/refresh')).toHaveLength(0);
    expect(useSession.getState().notice).toBeNull();
  });
});
