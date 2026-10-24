/**
 * Respaldo de EcoSur Manager.
 *
 *   npm run backup
 *
 * 1. Copia completa de la base (pg_dump, formato comprimido) → ecosur_dev_AAAAMMDD_HHMMSS.dump
 * 2. Comprueba que el archivo se pueda leer (pg_restore --list) y guarda su huella SHA-256.
 * 3. Si hay archivos subidos (logotipo, fotos), los empaqueta en archivos_AAAAMMDD_HHMMSS.tar
 * 4. Borra respaldos antiguos según la retención (BACKUP_KEEP_DAYS / BACKUP_KEEP_MIN).
 *
 * Carpeta: BACKUP_DIR (por defecto C:\Users\<usuario>\EcoSur-Respaldos). Registro: respaldos.log
 * Termina con código 1 si algo falla, para que el Programador de tareas lo marque como error.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { config, dockerExec, ensureDatabaseRunning, log, run, timestamp } from './backup-common.mjs';

const DUMP_RE = /^ecosur_.+_\d{8}_\d{6}\.dump$/;
const FILES_RE = /^archivos_\d{8}_\d{6}\.tar$/;

function backupDatabase(ts) {
  const name = `${config.dbName}_${ts}.dump`;
  const inContainer = `/tmp/${name}`;
  const target = join(config.backupDir, name);
  dockerExec(['pg_dump', '-U', config.dbUser, '-d', config.dbName, '--format=custom', '--no-owner', `--file=${inContainer}`]);
  try {
    run('docker', ['cp', `${config.container}:${inContainer}`, target]);
  } finally {
    dockerExec(['rm', '-f', inContainer]);
  }

  // Verificación: el archivo existe, no está vacío y PostgreSQL puede leer su índice.
  const size = existsSync(target) ? statSync(target).size : 0;
  if (size === 0) throw new Error(`El respaldo ${name} quedó vacío.`);
  const toc = dockerExec(['pg_restore', '--list'], { input: readFileSync(target) });
  const tables = toc.split('\n').filter((l) => l.includes(' TABLE DATA ')).length;
  if (tables === 0) throw new Error(`El respaldo ${name} no contiene datos de tablas.`);

  const sha = createHash('sha256').update(readFileSync(target)).digest('hex');
  writeFileSync(`${target}.sha256`, `${sha} *${name}\n`);
  return { name, size, tables };
}

function backupFiles(ts) {
  if (!existsSync(config.storageDir) || readdirSync(config.storageDir).length === 0) return null;
  const name = `archivos_${ts}.tar`;
  // En Windows se usa el tar del sistema (el de Git Bash no entiende rutas como C:\...).
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  run(tar, ['-cf', join(config.backupDir, name), '-C', dirname(config.storageDir), basename(config.storageDir)]);
  return name;
}

function applyRetention() {
  const limit = Date.now() - config.keepDays * 24 * 60 * 60 * 1000;
  const removed = [];
  for (const re of [DUMP_RE, FILES_RE]) {
    const files = readdirSync(config.backupDir)
      .filter((f) => re.test(f))
      .map((f) => ({ f, mtime: statSync(join(config.backupDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime); // más reciente primero
    for (const { f, mtime } of files.slice(config.keepMin)) {
      if (mtime < limit) {
        rmSync(join(config.backupDir, f));
        rmSync(join(config.backupDir, `${f}.sha256`), { force: true });
        removed.push(f);
      }
    }
  }
  return removed;
}

try {
  mkdirSync(config.backupDir, { recursive: true });
  ensureDatabaseRunning();
  const ts = timestamp();
  const db = backupDatabase(ts);
  log(`✔ Base de datos: ${db.name} (${(db.size / 1024).toFixed(1)} KB, ${db.tables} tablas) verificado`);
  const files = backupFiles(ts);
  log(files ? `✔ Archivos subidos: ${files}` : '· Sin archivos subidos (logotipo/fotos) que respaldar');
  const removed = applyRetention();
  if (removed.length) log(`· Retención: se borraron ${removed.length} respaldos con más de ${config.keepDays} días`);
  log(`Respaldo terminado en ${config.backupDir}`);
} catch (err) {
  log(`✖ Respaldo FALLIDO: ${err.message}`);
  process.exit(1);
}
