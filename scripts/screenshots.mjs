/**
 * Capturas de pantalla de la versión web de la app (revisión visual del diseño).
 * Usa Microsoft Edge sin ventana, controlado por su protocolo de depuración (CDP).
 * No requiere dependencias: Node 24 incluye fetch y WebSocket.
 *
 * Requisitos: `npm run dev` corriendo (API en 3000 y Expo en 8081).
 * Uso:
 *   $env:SHOT_EMAIL="admin@ecosur.local"; $env:SHOT_PASSWORD="..."; node scripts/screenshots.mjs [carpeta] [ancho]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve(process.argv[2] ?? 'screenshots');
const WIDTH = Number(process.argv[3] ?? 390);
const HEIGHT = Number(process.env.SHOT_HEIGHT ?? 1400);
const APP = process.env.SHOT_APP ?? 'http://localhost:8081';
const API = process.env.SHOT_API ?? 'http://localhost:3000/api/v1';
const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { SHOT_EMAIL: email, SHOT_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error('Define SHOT_EMAIL y SHOT_PASSWORD');
  process.exit(1);
}

// 1. Sesión y algunos ids reales para las pantallas de detalle
const login = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json();
if (!login.accessToken) throw new Error(`Login falló: ${JSON.stringify(login)}`);
const auth = { Authorization: `Bearer ${login.accessToken}` };
const first = async (path) => (await (await fetch(`${API}${path}`, { headers: auth })).json()).items?.[0]?.id;
const ids = {
  customer: await first('/customers?pageSize=1'),
  quote: await first('/quotes?pageSize=1'),
  sale: await first('/sales?pageSize=1'),
  order: await first('/service-orders?pageSize=1'),
  warranty: await first('/warranties?pageSize=1'),
  payment: await first('/payments?pageSize=1'),
};

const routes = [
  ['01-login', '/login', false],
  ['02-inicio', '/'],
  ['03-clientes', '/customers'],
  ['04-cotizaciones', '/quotes'],
  ['05-servicios', '/services'],
  ['06-mas', '/more'],
  ['07-nueva-cotizacion', '/quotes/new'],
  ids.quote && ['08-cotizacion', `/quotes/${ids.quote}`],
  ids.customer && ['09-cliente', `/customers/${ids.customer}`],
  ids.sale && ['10-venta', `/sales/${ids.sale}`],
  ids.payment && ['11-pago', `/payments/${ids.payment}`],
  ids.order && ['12-orden', `/service-orders/${ids.order}`],
  ids.warranty && ['13-garantia', `/warranties/${ids.warranty}`],
  ['14-catalogo', '/catalog'],
  ['15-reportes', '/reports'],
  ['16-configuracion', '/settings'],
  ['17-datos-negocio', '/settings/business'],
  ['18-nuevo-cliente', '/customers/new'],
].filter(Boolean);

// 2. Edge sin ventana
const profile = join(tmpdir(), `ecosur-edge-${Date.now()}`);
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(250);
  try {
    target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
  } catch { /* aún arrancando */ }
}
if (!target) throw new Error('No se pudo iniciar Edge');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const id = ++seq;
    pending.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: WIDTH < 700 });

mkdirSync(OUT, { recursive: true });
const shoot = async (name, path) => {
  const before = consoleErrors.length;
  await send('Page.navigate', { url: `${APP}${path}` });
  await sleep(3500);
  const { result } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(result.data, 'base64'));
  const errs = consoleErrors.slice(before);
  console.log(`✔ ${name}${errs.length ? `  (${errs.length} error(es) de consola)` : ''}`);
  errs.forEach((e) => console.log(`    ${String(e).split('\n')[0].slice(0, 200)}`));
};

// Login primero sin sesión; luego se guarda la sesión como lo hace la app web.
await shoot(...routes[0]);
await send('Runtime.evaluate', {
  expression: `localStorage.setItem('ecosur.accessToken', ${JSON.stringify(login.accessToken)});
    localStorage.setItem('ecosur.refreshToken', ${JSON.stringify(login.refreshToken)});
    localStorage.setItem('ecosur.user', ${JSON.stringify(JSON.stringify(login.user))});`,
});
for (const [name, path] of routes.slice(1)) await shoot(name, path);

// Cierra la sesión creada para las capturas.
await fetch(`${API}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: login.refreshToken }) });
ws.close();
edge.kill();
console.log(`Capturas en ${OUT}`);
