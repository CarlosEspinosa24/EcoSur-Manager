import { checkServer, displayServer, isLocalNetworkHost, normalizeServerUrl, resolveApiUrl } from '@/lib/server-url';

const ok = (input: string) => {
  const r = normalizeServerUrl(input);
  if (!r.ok) throw new Error(`se esperaba válida: ${input} → ${r.error}`);
  return r.url;
};
const err = (input: string) => {
  const r = normalizeServerUrl(input);
  if (r.ok) throw new Error(`se esperaba inválida: ${input} → ${r.url}`);
  return r.error;
};

describe('normalizeServerUrl', () => {
  it('acepta lo que la PC muestra o el usuario escribe y lo convierte en la URL de la API', () => {
    expect(ok('192.168.1.50:3000')).toBe('http://192.168.1.50:3000/api/v1');
    expect(ok('  http://192.168.1.50:3000/  ')).toBe('http://192.168.1.50:3000/api/v1');
    expect(ok('http://192.168.1.50:3000/api/v1')).toBe('http://192.168.1.50:3000/api/v1');
    expect(ok('http://192.168.1.50:3000/api/v1/')).toBe('http://192.168.1.50:3000/api/v1');
    expect(ok('HTTP://PC-Oficina:4000')).toBe('http://pc-oficina:4000/api/v1');
  });

  it('usa el puerto 3000 si no se indica en la red local', () => {
    expect(ok('192.168.1.50')).toBe('http://192.168.1.50:3000/api/v1');
    expect(ok('10.0.2.2')).toBe('http://10.0.2.2:3000/api/v1'); // emulador de Android
    expect(ok('mi-pc.local')).toBe('http://mi-pc.local:3000/api/v1');
  });

  it('permite https en internet, sin forzar puerto, y conserva un prefijo de ruta', () => {
    expect(ok('https://ecosur.midominio.mx')).toBe('https://ecosur.midominio.mx/api/v1');
    expect(ok('https://midominio.mx/ecosur/')).toBe('https://midominio.mx/ecosur/api/v1');
    expect(ok('https://192.168.1.50:3443')).toBe('https://192.168.1.50:3443/api/v1');
  });

  it('rechaza http hacia internet (solo se permite sin cifrar en la red local)', () => {
    expect(err('http://ecosur.midominio.mx')).toMatch(/https/);
    expect(err('8.8.8.8:3000')).toMatch(/red local/);
  });

  it('explica los valores ausentes o inválidos', () => {
    expect(err('')).toMatch(/Escribe la dirección/);
    expect(err('   ')).toMatch(/Escribe la dirección/);
    expect(err('ftp://192.168.1.50')).toMatch(/http:\/\/ o https:\/\//);
    expect(err('192.168.1.50:99999')).toMatch(/puerto/);
    expect(err('192.168.1.50:3000?x=1')).toMatch(/"\?"/);
    expect(err('usuario:clave@192.168.1.50')).toMatch(/usuario ni contraseña/);
    expect(err('192.168 .1.50')).toMatch(/no es válida/);
    expect(err('http://')).toMatch(/no es válida/);
    expect(err('mi..pc')).toMatch(/no es válida/);
  });
});

describe('isLocalNetworkHost', () => {
  it('reconoce las redes privadas y descarta las públicas', () => {
    for (const h of ['localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.0.10', 'pc-oficina', 'nas.local', '[::1]', '[fd12::1]', '[fe80::1]']) {
      expect(isLocalNetworkHost(h)).toBe(true);
    }
    for (const h of ['172.15.0.1', '172.32.0.1', '8.8.8.8', 'midominio.mx', '[2001:db8::1]']) {
      expect(isLocalNetworkHost(h)).toBe(false);
    }
  });
});

describe('displayServer', () => {
  it('muestra la dirección sin http:// ni /api/v1', () => {
    expect(displayServer('http://192.168.1.50:3000/api/v1')).toBe('192.168.1.50:3000');
    expect(displayServer('https://ecosur.mx/api/v1')).toBe('https://ecosur.mx');
  });
});

describe('resolveApiUrl', () => {
  const metroWeb = { protocol: 'http:', hostname: 'localhost', port: '8081', origin: 'http://localhost:8081' };
  const builtWeb = { protocol: 'http:', hostname: '192.168.1.50', port: '3000', origin: 'http://192.168.1.50:3000' };

  it('web compilada: misma dirección de la página, aunque haya una dirección guardada', () => {
    expect(resolveApiUrl({ platform: 'web', location: builtWeb, saved: 'http://10.0.0.9:3000/api/v1' })).toEqual({ url: 'http://192.168.1.50:3000/api/v1', source: 'web' });
  });

  it('web con Metro (8081): el puerto 3000 del mismo host', () => {
    expect(resolveApiUrl({ platform: 'web', location: metroWeb, configured: 'auto' })).toEqual({ url: 'http://localhost:3000/api/v1', source: 'web' });
  });

  it('teléfono: la dirección guardada tiene prioridad sobre la compilación y Expo Go', () => {
    expect(
      resolveApiUrl({ platform: 'android', saved: 'http://192.168.1.77:3000/api/v1', configured: 'https://ecosur.mx', hostUri: '192.168.1.20:8081' }),
    ).toEqual({ url: 'http://192.168.1.77:3000/api/v1', source: 'saved' });
  });

  it('teléfono sin dirección guardada: compilación › Expo Go › ninguna', () => {
    expect(resolveApiUrl({ platform: 'android', configured: 'https://ecosur.mx', hostUri: '192.168.1.20:8081' })).toEqual({ url: 'https://ecosur.mx/api/v1', source: 'build' });
    expect(resolveApiUrl({ platform: 'android', configured: 'auto', hostUri: '192.168.1.20:8081' })).toEqual({ url: 'http://192.168.1.20:3000/api/v1', source: 'expo' });
    expect(resolveApiUrl({ platform: 'android', configured: '' })).toEqual({ url: '', source: 'none' });
  });

  it('Expo Go con --tunnel: no inventa la API en el dominio del túnel (se pide en el login)', () => {
    expect(resolveApiUrl({ platform: 'android', configured: 'auto', hostUri: 'abc123-anonymous-8081.exp.direct' })).toEqual({ url: '', source: 'none' });
    expect(resolveApiUrl({ platform: 'android', saved: 'http://192.168.1.77:3000/api/v1', hostUri: 'abc123.exp.direct:80' }).source).toBe('saved');
  });

  it('ignora una EXPO_PUBLIC_API_URL inválida y lo avisa', () => {
    const r = resolveApiUrl({ platform: 'android', configured: 'http://ecosur.mx', hostUri: '192.168.1.20:8081' });
    expect(r.source).toBe('expo');
    expect(r.warning).toMatch(/EXPO_PUBLIC_API_URL/);
  });

  it('ignora una dirección guardada dañada', () => {
    expect(resolveApiUrl({ platform: 'android', saved: 'no es una url', hostUri: '192.168.1.20:8081' }).source).toBe('expo');
  });
});

describe('checkServer', () => {
  const api = 'http://192.168.1.50:3000/api/v1';
  const respond = (status: number, body: string) => async () => ({ ok: status >= 200 && status < 300, status, text: async () => body });

  it('acepta solo la respuesta de salud de EcoSur Manager', async () => {
    expect(await checkServer(api, respond(200, '{"status":"ok","time":"x"}'))).toEqual({ ok: true });
  });

  it('distingue base caída, otro programa, error del servidor y falta de conexión', async () => {
    expect(await checkServer(api, respond(503, '{}'))).toMatchObject({ ok: false, reason: 'db-down' });
    expect(await checkServer(api, respond(200, '<html>router</html>'))).toMatchObject({ ok: false, reason: 'not-ecosur' });
    expect(await checkServer(api, respond(404, 'Not found'))).toMatchObject({ ok: false, reason: 'not-ecosur' });
    expect(await checkServer(api, respond(500, '{}'))).toMatchObject({ ok: false, reason: 'http-error' });
    const offline = async () => {
      throw new TypeError('Network request failed');
    };
    const r = await checkServer(api, offline);
    expect(r).toMatchObject({ ok: false, reason: 'network' });
    if (!r.ok) expect(r.message).toContain('192.168.1.50:3000');
  });

  it('se rinde a tiempo si el servidor no contesta', async () => {
    const hang = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    const r = await checkServer(api, hang, 50);
    expect(r).toMatchObject({ ok: false, reason: 'timeout' });
    if (!r.ok) expect(r.message).toMatch(/firewall/);
  });
});
