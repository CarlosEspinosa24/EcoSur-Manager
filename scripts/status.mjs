/**
 * Estado de EcoSur Manager (solo lectura, no cambia nada):  npm run status
 * Termina con código 0 si todo está bien y 1 si algo necesita atención.
 */
import { spawnSync } from 'node:child_process';
import { config as backupConfig, readEnvFile } from './backup-common.mjs';
import { API_PORT, BACKEND, METRO_PORT, apiHealth, buildState, databaseState, dependencyState, diskSpace, lastBackup, migrationState, pickLanIp, portInUse, servesWeb } from './local-common.mjs';
import { join } from 'node:path';

let problems = 0;
const row = (label, symbol, text) => {
  if (symbol === '✖') problems++;
  console.log(`${label.padEnd(30, '.')} ${symbol} ${text}`);
};
const fmt = (d) => d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

console.log('EcoSur Manager — estado\n');

// Dependencias de npm
const deps = dependencyState();
if (!deps.length) row('Dependencias npm', '✔', 'instaladas (raíz, backend, mobile)');
else {
  const missing = deps.some((p) => p.state === 'missing');
  row('Dependencias npm', missing ? '✖' : '⚠', `${deps.map((p) => `${p.name} ${p.state === 'missing' ? 'sin instalar' : 'desactualizada'}`).join(' · ')} (npm run deps)`);
}

// Docker y PostgreSQL
const db = databaseState(backupConfig.container);
if (!db.docker) {
  row('Docker', '✖', 'no responde (abre Docker Desktop)');
  row('PostgreSQL', '✖', 'sin Docker no se puede comprobar');
} else {
  row('Docker', '✔', 'responde');
  if (!db.exists) row('PostgreSQL', '✖', `no existe el contenedor ${backupConfig.container} (ejecuta npm run db)`);
  else if (db.status !== 'running') row('PostgreSQL', '✖', `contenedor ${db.status} (enciéndelo con npm run db o npm run local)`);
  else {
    const local = db.ports.every((p) => p.startsWith('127.0.0.1:'));
    const healthy = db.health === 'healthy';
    row('PostgreSQL', healthy && local ? '✔' : '✖', `${healthy ? 'encendido y sano' : `estado ${db.health || 'desconocido'}`} · ${local ? 'solo en esta PC' : 'ATENCIÓN: expuesto a la red'} (${db.ports.join(', ')})`);
  }
}

// API y modo
const port = Number(readEnvFile(join(BACKEND, '.env')).PORT || API_PORT);
const health = await apiHealth(port);
const metro = await portInUse(METRO_PORT);
if (health === 'off') {
  row(`API (localhost:${port})`, '·', (await portInUse(port)) ? `el puerto ${port} está ocupado por otro programa` : 'apagada (inicia con npm run local)');
} else if (health === 'ok') {
  const web = await servesWeb(port);
  row(`API (localhost:${port})`, '✔', `responde · ${web ? 'modo local (sirve la web)' : 'modo desarrollo (sin web compilada)'}`);
} else {
  row(`API (localhost:${port})`, '✖', health === 'db-down' ? 'responde, pero no llega a la base de datos (503)' : 'responde con error');
}
row(`Metro (${METRO_PORT})`, '·', metro ? 'corriendo (modo desarrollo)' : 'no está corriendo');

// Compilaciones
const builds = buildState();
const buildText = { ok: 'al día', stale: 'más antigua que el código', missing: 'no compilada' };
const buildSymbol = builds.api === 'missing' || builds.web === 'missing' ? '✖' : builds.api === 'stale' || builds.web === 'stale' ? '⚠' : '✔';
row('Compilaciones', buildSymbol, `API ${buildText[builds.api]} · web ${buildText[builds.web]}${buildSymbol === '✔' ? '' : ' (npm run local:build)'}`);

// Migraciones (solo si hay base)
if (db.docker && db.status === 'running') {
  const m = migrationState();
  row('Migraciones', m.state === 'ok' ? '✔' : '✖', m.state === 'ok' ? 'sin pendientes' : m.state === 'pending' ? 'HAY PENDIENTES (respalda y aplica: ver docs/LOCAL_MODE.md)' : 'no se pudo revisar');
} else {
  row('Migraciones', '·', 'sin base de datos no se puede revisar');
}

// Respaldos
const backup = lastBackup(backupConfig.backupDir);
if (!backup) row('Último respaldo', '✖', `sin registro en ${backupConfig.backupDir}`);
else {
  const old = Date.now() - backup.when.getTime() > 48 * 3600 * 1000;
  row('Último respaldo', !backup.ok ? '✖' : old ? '⚠' : '✔', `${fmt(backup.when)} · ${backup.ok ? 'correcto' : 'FALLÓ'}${old ? ' · tiene más de 2 días' : ''}`);
}
if (process.platform === 'win32') {
  const r = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', "$i = Get-ScheduledTaskInfo -TaskName 'EcoSur Manager - Respaldo diario' -ErrorAction SilentlyContinue; if ($i) { $i.NextRunTime.ToString('o') }"],
    { encoding: 'utf8' },
  );
  const next = r.stdout.trim();
  row('Respaldo programado', next ? '✔' : '⚠', next ? `próximo: ${fmt(new Date(next))}` : 'no programado (npm run backup:schedule)');
}

// Espacio en disco
const disk = diskSpace();
row(
  'Espacio en disco',
  disk.level === 'critical' ? '✖' : disk.level === 'low' ? '⚠' : '✔',
  `${disk.freeGb.toFixed(1)} GB libres${disk.level === 'ok' ? '' : ' (con poco espacio pueden fallar la base de datos y los respaldos; libera espacio)'}`,
);

// Direcciones
const ip = pickLanIp();
row('Direcciones', '·', `http://localhost:${port}${ip ? ` · http://${ip}:${port}` : ''}`);

console.log(problems ? `\n${problems} punto(s) necesitan atención.` : '\nTodo en orden.');
process.exit(problems ? 1 : 0);
