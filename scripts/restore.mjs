/**
 * Restauración de un respaldo de EcoSur Manager. Nunca sobrescribe ni borra una base existente.
 *
 * Paso 1 — restaurar en una base NUEVA y revisar su contenido:
 *   npm run backup:restore -- "C:\Users\<usuario>\EcoSur-Respaldos\ecosur_dev_20261024_013223.dump"
 *   (opcional: --into nombre_de_base; por defecto ecosur_restaurada_AAAAMMDD_HHMMSS)
 *
 * Paso 2 — solo si quieres que la app use esa base (con la API detenida: npm run stop):
 *   npm run backup:restore -- --activate ecosur_restaurada_AAAAMMDD_HHMMSS
 *   La base actual NO se borra: se renombra a <nombre>_anterior_AAAAMMDD_HHMMSS.
 *
 * Guía completa: docs/BACKUPS.md
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { config, dockerExec, ensureDatabaseRunning, psql, run, tableCounts, timestamp } from './backup-common.mjs';

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};

const VALID_NAME = /^[a-z][a-z0-9_]{0,62}$/;
const exists = (db) => psql('postgres', `select count(*) from pg_database where datname = '${db}'`) === '1';

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function printCounts(counts) {
  const rows = Object.entries(counts);
  console.log(`  ${rows.length} tablas:`);
  for (const [t, n] of rows) console.log(`    ${t.padEnd(26)} ${n}`);
}

function restore(file, into) {
  if (!existsSync(file)) fail(`No existe el archivo ${file}`);
  if (!VALID_NAME.test(into)) fail(`Nombre de base no válido: ${into} (usa minúsculas, números y _)`);
  if (exists(into)) fail(`La base ${into} ya existe. Elige otro nombre con --into; no se sobrescriben bases.`);

  const shaFile = `${file}.sha256`;
  if (existsSync(shaFile)) {
    const expected = readFileSync(shaFile, 'utf8').split(/\s/)[0];
    const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
    if (expected !== actual) fail('La huella SHA-256 no coincide: el archivo está dañado o fue modificado.');
    console.log('✔ Huella SHA-256 correcta');
  } else {
    console.log('· Sin archivo .sha256: no se pudo comprobar la huella');
  }

  const inContainer = `/tmp/restore_${basename(file).replace(/[^\w.-]/g, '_')}`;
  run('docker', ['cp', file, `${config.container}:${inContainer}`]);
  try {
    dockerExec(['createdb', '-U', config.dbUser, into]);
    dockerExec(['pg_restore', '-U', config.dbUser, '-d', into, '--no-owner', '--exit-on-error', inContainer]);
  } catch (err) {
    fail(`La restauración falló: ${err.message}\n  La base parcial ${into} quedó creada; puedes revisarla o borrarla a mano.`);
  } finally {
    dockerExec(['rm', '-f', inContainer]);
  }
  console.log(`✔ Respaldo restaurado en la base nueva "${into}"`);
  printCounts(tableCounts(into));
  console.log(`\nLa app sigue usando "${config.dbName}". Para cambiarla a esta base, lee docs/BACKUPS.md (paso "Activar").`);
}

function activate(source, target) {
  if (!VALID_NAME.test(source) || !exists(source)) fail(`No existe la base ${source}`);
  if (source === target) fail('La base a activar ya es la que usa la app.');
  const connections = psql('postgres', `select count(*) from pg_stat_activity where datname = '${target}'`);
  if (connections !== '0') {
    fail(`La base ${target} tiene ${connections} conexión(es) abiertas. Detén la API (npm run stop) y vuelve a intentarlo.`);
  }
  const previous = `${target}_anterior_${timestamp()}`;
  if (exists(target)) psql('postgres', `ALTER DATABASE "${target}" RENAME TO "${previous}"`);
  psql('postgres', `ALTER DATABASE "${source}" RENAME TO "${target}"`);
  console.log(`✔ La app ahora usará la base restaurada (renombrada a "${target}").`);
  console.log(`  La base anterior se conserva como "${previous}" (no se borró).`);
  console.log('  Inicia la app con: npm run dev');
}

ensureDatabaseRunning();
const toActivate = option('--activate');
const target = option('--target') ?? config.dbName; // --target solo para pruebas del procedimiento
if (toActivate) {
  activate(toActivate, target);
} else {
  const into = option('--into') ?? `ecosur_restaurada_${timestamp()}`;
  if (!args[0]) fail('Indica el archivo .dump a restaurar. Ejemplo: npm run backup:restore -- "C:\\ruta\\ecosur_dev_....dump"');
  restore(args[0], into);
}
