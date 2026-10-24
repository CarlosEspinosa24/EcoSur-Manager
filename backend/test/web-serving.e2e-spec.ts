import { INDEX_MARKER } from './web-fixture.js'; // primero: define WEB_DIR antes de cargar la app
import request from 'supertest';
import { API_PREFIX } from '../src/setup-app.js';
import { createTestApp, TestContext } from './helpers.js';

describe('Web compilada servida por la API (e2e)', () => {
  let ctx: TestContext;
  const server = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
    delete process.env.WEB_DIR;
  });

  it('sirve index.html en la raíz, sin caché', async () => {
    const res = await request(server()).get('/').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.text).toContain(INDEX_MARKER);
  });

  it('sirve index.html en rutas profundas de la app (recargar /quotes/123)', async () => {
    for (const path of ['/quotes/123', '/customers/abc/edit', '/settings/business']) {
      const res = await request(server()).get(path).expect(200);
      expect(res.text).toContain(INDEX_MARKER);
    }
  });

  it('sirve los archivos estáticos y da 404 a los que no existen (no devuelve index.html)', async () => {
    const js = await request(server()).get('/_expo/static/js/entry.js').expect(200);
    expect(js.headers['content-type']).toMatch(/javascript/);
    const missing = await request(server()).get('/_expo/static/js/no-existe.js').expect(404);
    expect(missing.text).not.toContain(INDEX_MARKER);
  });

  it('las rutas de la API siguen respondiendo JSON, nunca index.html', async () => {
    const health = await request(server()).get(`/${API_PREFIX}/health`).expect(200);
    expect(health.body.status).toBe('ok');

    const unknown = await request(server()).get(`/${API_PREFIX}/no-existe`).expect(404);
    expect(unknown.headers['content-type']).toMatch(/application\/json/);
    expect(unknown.body.code).toBe('NOT_FOUND');

    const noToken = await request(server()).get(`/${API_PREFIX}/customers`).expect(401);
    expect(noToken.body.code).toBe('AUTH_REQUIRED');

    const withToken = await ctx.api.get('/customers').expect(200);
    expect(withToken.headers['content-type']).toMatch(/application\/json/);

    const apiRoot = await request(server()).get('/api').expect(404);
    expect(apiRoot.text).not.toContain(INDEX_MARKER);
  });

  it('solo GET/HEAD reciben la web: otros métodos fuera de /api no devuelven index.html', async () => {
    const res = await request(server()).post('/quotes/123').send({});
    expect(res.status).toBe(404);
    expect(res.text).not.toContain(INDEX_MARKER);
  });

  it('CSP: conserva las protecciones y solo permite blob: en imágenes, sin forzar https', async () => {
    const csp: string = (await request(server()).get('/').expect(200)).headers['content-security-policy'];
    const directives = Object.fromEntries(
      csp.split(';').map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]),
    );
    expect(directives['default-src']).toEqual(["'self'"]);
    expect(directives['script-src']).toEqual(["'self'"]);
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(directives['frame-ancestors']).toEqual(["'self'"]);
    expect(directives['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(directives).not.toHaveProperty('upgrade-insecure-requests');
  });
});
