/**
 * Utilidades compartidas por el modo local (local.mjs, local-build.mjs, status.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statfsSync, statSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BACKEND = join(ROOT, 'backend');
export const MOBILE = join(ROOT, 'mobile');
export const API_PORT = 3000;
export const METRO_PORT = 8081;
export const WEB_BUILD = join(MOBILE, 'web-build');
export const API_BUILD = join(BACKEND, 'dist', 'main.js');
/** Marca que deja "npm run local:stop" para que el lanzador sepa que la detención fue voluntaria. */
export const STOP_FLAG = join(os.tmpdir(), 'ecosur-local-stop.flag');

/** IP de la PC en la red Wi‑Fi/Ethernet (misma lógica que scripts/dev.mjs). */
export function pickLanIp() {
  if (process.env.DEV_HOST) return process.env.DEV_HOST;
  const candidates = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      // Adaptadores virtuales (WSL, Hyper-V, VirtualBox, VMware, Docker) no son alcanzables desde el teléfono.
      if (/vethernet|virtualbox|vmware|hyper-v|docker|wsl|loopback/i.test(name)) continue;
      const score = /wi-?fi|wlan|wireless|inal[aá]mbrica/i.test(name) ? 2 : /ethernet|eth|en\d/i.test(name) ? 1 : 0;
      candidates.push({ address: a.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

const canBind = (port) =>
  new Promise((done) => {
    const s = net.createServer();
    s.once('error', () => done(false));
    s.once('listening', () => s.close(() => done(true)));
    s.listen(port, '0.0.0.0');
  });

const acceptsConnections = (port) =>
  new Promise((done) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.setTimeout(1000);
    socket.once('connect', () => { socket.destroy(); done(true); });
    socket.once('timeout', () => { socket.destroy(); done(false); });
    socket.once('error', () => done(false));
  });

/**
 * ¿Hay un programa usando el puerto? En Windows no basta con intentar ocuparlo
 * (Metro, por ejemplo, permite que otro proceso escuche en el mismo puerto), así que también
 * se comprueba si alguien acepta conexiones.
 */
export const portInUse = async (port) => (await acceptsConnections(port)) || !(await canBind(port));

/**
 * GET a la PC: { status, type, body } o null si no responde. Usa node:http y no fetch: en Windows,
 * process.exit() poco después de un fetch hace fallar a Node 24 ("Assertion failed … async.c").
 */
const localGet = (port, path) =>
  new Promise((done) => {
    const req = http.get({ host: 'localhost', port, path, agent: false, timeout: 3000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => done({ status: res.statusCode, type: res.headers['content-type'] ?? '', body }));
    });
    req.once('timeout', () => req.destroy());
    req.once('error', () => done(null));
  });

/**
 * Consulta /health: 'ok', 'db-down' (503), 'error' (otra respuesta) o 'off' (no responde).
 * 'ok' exige la respuesta de EcoSur ({"status":"ok"}), no solo un 200 de cualquier programa.
 */
export async function apiHealth(port = API_PORT) {
  const res = await localGet(port, '/api/v1/health');
  if (!res) return 'off';
  if (res.status === 503) return 'db-down';
  try {
    return res.status === 200 && JSON.parse(res.body).status === 'ok' ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

/** ¿La API de ese puerto sirve la web compilada (modo local) o solo la API (modo desarrollo)? */
export async function servesWeb(port = API_PORT) {
  const res = await localGet(port, '/');
  return res?.status === 200 && res.type.includes('text/html');
}

/** Fecha de modificación más reciente dentro de una carpeta (recursivo). */
export function newestMtime(path) {
  if (!existsSync(path)) return 0;
  const st = statSync(path);
  if (!st.isDirectory()) return st.mtimeMs;
  let newest = 0;
  for (const entry of readdirSync(path)) newest = Math.max(newest, newestMtime(join(path, entry)));
  return newest;
}

/** Estado de las compilaciones: si faltan o si el código es más nuevo que lo compilado. */
export function buildState() {
  const apiBuilt = existsSync(API_BUILD) ? statSync(API_BUILD).mtimeMs : 0;
  const webIndex = join(WEB_BUILD, 'index.html');
  const webBuilt = existsSync(webIndex) ? statSync(webIndex).mtimeMs : 0;
  const apiSource = Math.max(newestMtime(join(BACKEND, 'src')), newestMtime(join(BACKEND, 'prisma', 'schema.prisma')));
  const webSource = Math.max(newestMtime(join(MOBILE, 'src')), newestMtime(join(MOBILE, 'assets')), newestMtime(join(MOBILE, 'app.json')));
  return {
    api: !apiBuilt ? 'missing' : apiSource > apiBuilt ? 'stale' : 'ok',
    web: !webBuilt ? 'missing' : webSource > webBuilt ? 'stale' : 'ok',
  };
}

/** `prisma migrate status` (solo lee): 'ok', 'pending' o 'error' con el detalle. */
export function migrationState() {
  // stdin 'ignore': nunca espera respuestas del teclado; timeout por si Prisma no responde.
  const r = spawnSync('npx prisma migrate status', { cwd: BACKEND, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
  if (r.error) return { state: 'error', out: `prisma migrate status no respondió: ${r.error.message}` };
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status === 0) return { state: 'ok', out };
  if (/following migration(s)? (have|has) not yet been applied|not yet been applied/i.test(out)) return { state: 'pending', out };
  return { state: 'error', out };
}

/**
 * Espacio libre en el disco del proyecto (donde también viven Docker y los respaldos).
 * Con poco espacio, PostgreSQL y los respaldos pueden fallar al escribir.
 */
export function diskSpace(path = ROOT) {
  const s = statfsSync(path);
  const freeGb = (s.bavail * s.bsize) / 1024 ** 3;
  return { freeGb, level: freeGb < 2 ? 'critical' : freeGb < 10 ? 'low' : 'ok' };
}

/** Último respaldo según respaldos.log: { ok, when, line } o null si no hay registro. */
export function lastBackup(backupDir) {
  const log = join(backupDir, 'respaldos.log');
  if (!existsSync(log)) return null;
  const lines = readFileSync(log, 'utf8').split(/\r?\n/).filter((l) => /\] [✔✖] (Base de datos|Respaldo FALLIDO)/.test(l));
  const line = lines.at(-1);
  if (!line) return null;
  return { ok: line.includes('✔'), when: new Date(line.slice(1, line.indexOf(']'))), line: line.slice(line.indexOf(']') + 2) };
}

/**
 * Dependencias de npm de cada carpeta: 'missing' si no hay node_modules (p. ej. un clon nuevo) y
 * 'stale' si package-lock.json cambió después de la última instalación (p. ej. tras un git pull).
 * Se comprueba antes de importar paquetes externos para mostrar un mensaje claro en vez de
 * ERR_MODULE_NOT_FOUND.
 */
export function dependencyState(dirs = [ROOT, BACKEND, MOBILE]) {
  const problems = [];
  for (const dir of dirs) {
    const name = dir === ROOT ? 'raíz' : dir.slice(ROOT.length + 1);
    const command = dir === ROOT ? 'npm ci' : `npm --prefix ${name} ci`;
    const installed = join(dir, 'node_modules', '.package-lock.json'); // lo escribe npm al instalar
    if (!existsSync(installed)) problems.push({ name, state: 'missing', command });
    else if (statSync(join(dir, 'package-lock.json')).mtimeMs > statSync(installed).mtimeMs + 1000) {
      problems.push({ name, state: 'stale', command });
    }
  }
  return problems;
}

/** Mensaje para dependencyState(): qué falta y el comando que lo corrige. */
export function dependencyMessage(problems) {
  return (
    problems.map((p) => `  · ${p.name}: ${p.state === 'missing' ? 'sin instalar' : 'el lockfile cambió desde la última instalación'} → ${p.command}`).join('\n') +
    '\n  O todas a la vez:  npm run deps'
  );
}

/**
 * Enciende PostgreSQL sin duplicar nada: si el contenedor ya corre no hace nada, si está detenido lo
 * arranca tal cual y solo si no existe lo crea con docker compose. Así no se recrea el contenedor de la
 * base real al trabajar desde otra copia del proyecto. Devuelve un mensaje de error o null.
 */
export async function ensureDatabase({ container, dbUser }, stdio = ['ignore', 'inherit', 'inherit']) {
  const db = databaseState(container);
  if (!db.docker) return 'Docker no responde. Abre Docker Desktop, espera a que diga "Engine running" y vuelve a intentarlo.';
  if (!db.exists) {
    if (!existsSync(join(ROOT, '.env'))) return 'Falta el archivo .env de la raíz (ver .env.example y docs/INSTALLATION.md).';
    if (spawnSync('docker compose up -d', { cwd: ROOT, shell: true, stdio }).status !== 0) return 'No se pudo crear la base de datos con docker compose.';
  } else if (db.status !== 'running') {
    if (spawnSync('docker', ['start', container], { stdio }).status !== 0) return `No se pudo encender el contenedor ${container}.`;
  }
  for (let i = 0; i < 30; i++) {
    if (spawnSync('docker', ['exec', container, 'pg_isready', '-U', dbUser], { encoding: 'utf8' }).status === 0) return null;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return `PostgreSQL no respondió en 30 segundos. Revisa Docker Desktop (contenedor ${container}).`;
}

/** Línea de comandos de un proceso (para no detener programas ajenos a EcoSur), o '' si no se puede leer. */
export function processCommandLine(pid) {
  const r =
    process.platform === 'win32'
      ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`], { encoding: 'utf8' })
      : spawnSync('ps', ['-o', 'args=', '-p', String(pid)], { encoding: 'utf8' });
  return (r.stdout ?? '').trim();
}

/** ¿La línea de comandos pertenece a esta copia del proyecto? */
export const isProjectCommand = (commandLine) => commandLine.toLowerCase().replaceAll('/', '\\').includes(ROOT.toLowerCase().replaceAll('/', '\\'));

/** Estado de Docker y del contenedor de la base, sin cambiar nada. */
export function databaseState(container = 'ecosur-postgres') {
  const docker = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8' });
  if (docker.status !== 0) return { docker: false };
  const inspect = spawnSync('docker', ['inspect', '-f', '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}', container], { encoding: 'utf8' });
  if (inspect.status !== 0) return { docker: true, exists: false };
  const [status, health] = inspect.stdout.trim().split('|');
  const ports = spawnSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).stdout.trim().split(/\r?\n/).filter(Boolean);
  return { docker: true, exists: true, status, health, ports };
}
