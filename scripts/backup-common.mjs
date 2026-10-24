/**
 * Configuración y utilidades compartidas por los scripts de respaldo (backup.mjs, restore.mjs,
 * backup-schedule.mjs). Trabajan con el contenedor de Docker, así que no requieren tener
 * instaladas las herramientas de PostgreSQL en Windows.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Lee un archivo .env sencillo (CLAVE=valor) sin dependencias. */
export function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const vars = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return vars;
}

const rootEnv = readEnvFile(join(ROOT, '.env'));
const backendEnv = readEnvFile(join(ROOT, 'backend', '.env'));
const setting = (name, fallback) => process.env[name] || rootEnv[name] || fallback;

export const config = {
  container: setting('POSTGRES_CONTAINER', 'ecosur-postgres'),
  dbUser: setting('POSTGRES_USER', 'ecosur'),
  dbName: setting('POSTGRES_DB', 'ecosur_dev'),
  // Fuera de OneDrive a propósito: los respaldos contienen datos personales de clientes.
  backupDir: resolve(setting('BACKUP_DIR', join(homedir(), 'EcoSur-Respaldos'))),
  // Retención: se borran respaldos con más de KEEP_DAYS días, pero siempre quedan al menos KEEP_MIN.
  keepDays: Number(setting('BACKUP_KEEP_DAYS', '60')),
  keepMin: Number(setting('BACKUP_KEEP_MIN', '10')),
  storageDir: resolve(ROOT, 'backend', setting('BACKUP_STORAGE_DIR', backendEnv.STORAGE_DIR || './storage')),
};

/** Ejecuta un comando y devuelve su salida; lanza un error legible si falla. */
export function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (r.error) throw new Error(`No se pudo ejecutar ${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}… falló:\n${(r.stderr || r.stdout || '').trim()}`);
  return r.stdout;
}

/** docker exec sobre el contenedor de la base (por socket local: no necesita contraseña). */
export const dockerExec = (args, options) => run('docker', ['exec', ...(options?.input ? ['-i'] : []), config.container, ...args], options);

export const psql = (db, sql) =>
  dockerExec(['psql', '-v', 'ON_ERROR_STOP=1', '-U', config.dbUser, '-d', db, '-Atc', sql]).trim();

/** Verifica que Docker responda y que el contenedor esté encendido (lo enciende si estaba detenido). */
export function ensureDatabaseRunning() {
  let state;
  try {
    state = run('docker', ['inspect', '-f', '{{.State.Status}}', config.container]).trim();
  } catch {
    throw new Error(`Docker no responde o no existe el contenedor ${config.container}. Abre Docker Desktop y vuelve a intentarlo.`);
  }
  if (state !== 'running') {
    run('docker', ['start', config.container]);
  }
  for (let i = 0; i < 30; i++) {
    const r = spawnSync('docker', ['exec', config.container, 'pg_isready', '-U', config.dbUser], { encoding: 'utf8' });
    if (r.status === 0) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); // espera 1 s
  }
  throw new Error('La base de datos no respondió a tiempo.');
}

/** Conteo de registros por tabla (para comprobar una restauración). */
export function tableCounts(db) {
  const out = psql(
    db,
    `select table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text
       from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
  );
  return Object.fromEntries(out.split('\n').filter(Boolean).map((l) => l.split('=')).map(([t, n]) => [t, Number(n)]));
}

export function timestamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Escribe en pantalla y en el registro respaldos.log de la carpeta de respaldos. */
export function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(message);
  try {
    mkdirSync(config.backupDir, { recursive: true });
    appendFileSync(join(config.backupDir, 'respaldos.log'), line + '\n');
  } catch {
    // si no se puede escribir el registro, al menos quedó en pantalla
  }
}
