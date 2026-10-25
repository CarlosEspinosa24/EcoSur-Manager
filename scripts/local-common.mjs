/**
 * Utilidades compartidas por el modo local (local.mjs, local-build.mjs, status.mjs).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync, statfsSync, statSync } from 'node:fs';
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

/** Fecha de modificación más reciente dentro de una carpeta (recursivo), sin las rutas de `skip`. */
export function newestMtime(path, skip = []) {
  if (!existsSync(path) || skip.includes(path)) return 0;
  const st = statSync(path);
  if (!st.isDirectory()) return st.mtimeMs;
  let newest = 0;
  for (const entry of readdirSync(path)) newest = Math.max(newest, newestMtime(join(path, entry), skip));
  return newest;
}

/** Estado de las compilaciones: si faltan o si el código es más nuevo que lo compilado. */
export function buildState() {
  const apiBuilt = existsSync(API_BUILD) ? statSync(API_BUILD).mtimeMs : 0;
  const webIndex = join(WEB_BUILD, 'index.html');
  const webBuilt = existsSync(webIndex) ? statSync(webIndex).mtimeMs : 0;
  // src/generated (cliente de Prisma) se regenera solo, p. ej. al instalar; schema.prisma ya refleja sus cambios.
  const apiSource = Math.max(newestMtime(join(BACKEND, 'src'), [join(BACKEND, 'src', 'generated')]), newestMtime(join(BACKEND, 'prisma', 'schema.prisma')));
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

// ── Windows: PowerShell, firewall, arranque automático y registro ──────────────────────────────

/** Cadena literal de PowerShell ('…' con las comillas simples duplicadas). */
export const psLiteral = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** Script de PowerShell codificado para -EncodedCommand (UTF‑16LE en base64): evita problemas de comillas. */
export const encodePowerShell = (script) => Buffer.from(script, 'utf16le').toString('base64');

/** Ejecuta PowerShell sin perfil ni preguntas: { ok, code, out, err }. */
export function powershell(script, timeout = 60_000) {
  const utf8 = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; '; // acentos correctos en la salida
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', utf8 + script], { encoding: 'utf8', timeout });
  return { ok: r.status === 0, code: r.status, out: (r.stdout ?? '').trim(), err: (r.stderr || r.error?.message || '').trim() };
}

/** Reglas propias de EcoSur en el Firewall de Windows (las únicas que crean o quitan los scripts). */
export const FIREWALL_GROUP = 'EcoSur Manager';
export const FIREWALL_RULES = {
  api: { name: 'EcoSur Manager API', what: 'la API y la web' },
  metro: { name: 'EcoSur Manager Metro (Expo Go)', what: 'Metro, para Expo Go' },
};

/** Script que (re)crea una regla entrante TCP solo para redes privadas. Necesita administrador. */
export function firewallRuleScript(name, port) {
  return [
    `Get-NetFirewallRule -DisplayName ${psLiteral(name)} -ErrorAction SilentlyContinue | Remove-NetFirewallRule`,
    `New-NetFirewallRule -DisplayName ${psLiteral(name)} -Group ${psLiteral(FIREWALL_GROUP)} -Direction Inbound -Protocol TCP ` +
      `-LocalPort ${Number(port)} -Profile Private -Action Allow -Description ${psLiteral('Creada por EcoSur Manager (npm run firewall). Solo redes privadas.')} | Out-Null`,
  ].join('; ');
}

/**
 * Reglas propias y perfil de las redes activas, sin cambiar nada ni pedir administrador:
 * { rules: [{ name, enabled, profile, ports }], networks: [{ name, category }] } o null si falla.
 */
export function firewallState() {
  if (process.platform !== 'win32') return null;
  const names = Object.values(FIREWALL_RULES).map((r) => psLiteral(r.name)).join(',');
  const r = powershell(
    `$rules = foreach ($n in @(${names})) { $x = Get-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue; ` +
      `if ($x) { $p = $x | Get-NetFirewallPortFilter; [pscustomobject]@{ name = $n; enabled = [string]$x.Enabled; profile = [string]$x.Profile; ports = [string]$p.LocalPort } } }; ` +
      `$nets = Get-NetConnectionProfile | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; category = [string]$_.NetworkCategory } }; ` +
      `[pscustomobject]@{ rules = @($rules); networks = @($nets) } | ConvertTo-Json -Depth 3 -Compress`,
  );
  if (!r.ok) return null;
  try {
    return JSON.parse(r.out);
  } catch {
    return null;
  }
}

/** ¿La regla deja pasar ese puerto en redes privadas? */
export const ruleAllows = (rule, port) =>
  !!rule && rule.enabled === 'True' && /Private|Any/.test(rule.profile) && (rule.ports === 'Any' || rule.ports.split(/[ ,]+/).includes(String(port)));

export const AUTOSTART_TASK = 'EcoSur Manager - Inicio automático';
export const LOG_DIR = join(ROOT, 'logs');
export const LOCAL_LOG = join(LOG_DIR, 'local.log');
export const AUTOSTART_MARK = '===== Inicio automático';

/**
 * Script de PowerShell que ejecuta la tarea: arranca `node scripts/local.mjs --autostart` en un proceso
 * aparte y sin ventana, y termina enseguida (la tarea queda libre; EcoSur sigue corriendo).
 */
export function autostartLauncherScript(node = process.execPath, root = ROOT) {
  const script = join(root, 'scripts', 'local.mjs');
  return `Start-Process -FilePath ${psLiteral(node)} -ArgumentList ${psLiteral(`"${script}"`)},'--autostart' -WorkingDirectory ${psLiteral(root)} -WindowStyle Hidden`;
}

/** Tarea de inicio automático: { registered, enabled, lastRun } o null si no se pudo consultar. */
export function autostartState() {
  if (process.platform !== 'win32') return null;
  const r = powershell(
    `$t = Get-ScheduledTask -TaskName ${psLiteral(AUTOSTART_TASK)} -ErrorAction SilentlyContinue; ` +
      `if (-not $t) { '{"registered":false}' } else { $i = $t | Get-ScheduledTaskInfo; ` +
      `[pscustomobject]@{ registered = $true; enabled = ($t.State -ne 'Disabled'); lastRun = $(if ($i.LastRunTime -and $i.LastRunTime.Year -gt 2000) { $i.LastRunTime.ToString('o') } else { $null }) } | ConvertTo-Json -Compress }`,
  );
  if (!r.ok) return null;
  try {
    return JSON.parse(r.out);
  } catch {
    return null;
  }
}

/**
 * Resultado del último inicio automático según el registro: { when, state: 'ok' | 'failed' | 'running', detail }
 * o null si nunca se ejecutó. 'running' = empezó pero aún no terminó de arrancar (o se cortó).
 */
export function lastAutostartRun(log = LOCAL_LOG) {
  if (!existsSync(log)) return null;
  const text = readFileSync(log, 'utf8');
  const start = text.lastIndexOf(AUTOSTART_MARK);
  if (start < 0) return null;
  const run = text.slice(start);
  const when = new Date(run.slice(AUTOSTART_MARK.length).trim().split(' =====')[0]);
  const failure = run.split(/\r?\n/).find((l) => l.startsWith('✖'));
  if (failure) return { when, state: 'failed', detail: failure.slice(1).trim() };
  if (/EcoSur Manager — modo local|ya está en marcha/.test(run)) return { when, state: 'ok' };
  return { when, state: 'running' };
}

/** Si el registro pasa de maxBytes, lo renombra a .old (se conserva un solo archivo anterior). */
export function rotateLog(log, maxBytes = 5 * 1024 ** 2) {
  if (existsSync(log) && statSync(log).size > maxBytes) renameSync(log, log.replace(/\.log$/, '.old.log'));
}

export const DOCKER_DESKTOP = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe');

/**
 * Espera a que Docker responda (al iniciar sesión, Docker Desktop tarda en arrancar). Si no responde
 * y está instalado, lo abre una vez. Devuelve true si Docker respondió dentro del plazo.
 */
export async function waitForDocker({ timeoutMs = 5 * 60_000, launch = true, log = () => {} } = {}) {
  const up = () => spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8', timeout: 20_000 }).status === 0;
  if (up()) return true;
  if (launch && process.platform === 'win32' && existsSync(DOCKER_DESKTOP)) {
    log('▶ Docker no responde: abriendo Docker Desktop…');
    spawn(DOCKER_DESKTOP, [], { detached: true, stdio: 'ignore' }).unref();
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    if (up()) return true;
  }
  return false;
}
