/**
 * Utilidades compartidas por el modo local (local.mjs, local-build.mjs, status.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statfsSync, statSync } from 'node:fs';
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

/** Consulta /health: 'ok', 'db-down' (503), 'error' (otra respuesta) o 'off' (no responde). */
export async function apiHealth(port = API_PORT) {
  try {
    const res = await fetch(`http://localhost:${port}/api/v1/health`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) return 'ok';
    return res.status === 503 ? 'db-down' : 'error';
  } catch {
    return 'off';
  }
}

/** ¿La API de ese puerto sirve la web compilada (modo local) o solo la API (modo desarrollo)? */
export async function servesWeb(port = API_PORT) {
  try {
    const res = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(3000) });
    return res.ok && (res.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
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
