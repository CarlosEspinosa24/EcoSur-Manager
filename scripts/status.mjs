/**
 * Estado de EcoSur Manager (solo lectura, no cambia nada):  npm run status
 * Termina con código 0 si todo está bien y 1 si algo necesita atención.
 */
import { spawnSync } from 'node:child_process';
import { config as backupConfig, readEnvFile } from './backup-common.mjs';
import {
  API_PORT, BACKEND, FIREWALL_RULES, METRO_PORT, apiHealth, autostartState, buildState, databaseState, dependencyState, diskSpace, firewallState,
  lastAutostartRun, lastBackup, migrationState, pickLanIp, portInUse, ruleAllows, servesWeb,
} from './local-common.mjs';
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

// Red local (Windows): tipo de red, firewall y arranque automático
if (process.platform === 'win32') {
  const fw = firewallState();
  if (!fw) row('Firewall', '·', 'no se pudo consultar');
  else {
    const publicNet = fw.networks.find((n) => n.category === 'Public');
    if (publicNet) row('Red', '⚠', `"${publicNet.name}" es PÚBLICA: los teléfonos no podrán conectarse (márcala como privada si es tu red)`);
    const apiRule = fw.rules.find((r) => r.name === FIREWALL_RULES.api.name);
    row(
      `Firewall (puerto ${port})`,
      ruleAllows(apiRule, port) ? '✔' : '⚠',
      ruleAllows(apiRule, port) ? 'regla de EcoSur activa (solo redes privadas)' : 'sin regla de EcoSur: el celular puede no conectarse (npm run firewall)',
    );
  }
  const task = autostartState();
  const run = lastAutostartRun();
  if (!task?.registered) row('Arranque automático', '·', 'no configurado (npm run local:autostart)');
  else if (!task.enabled) row('Arranque automático', '⚠', 'tarea desactivada en el Programador de tareas');
  else if (run?.state === 'failed') row('Arranque automático', '⚠', `el último (${fmt(run.when)}) falló: ${run.detail} · ver logs/local.log`);
  else row('Arranque automático', '✔', `al iniciar sesión${run ? ` · último: ${fmt(run.when)}${run.state === 'ok' ? ' correcto' : ''}` : ''}`);
}

// Direcciones
const ip = pickLanIp();
row('Direcciones', '·', `http://localhost:${port}${ip ? ` · http://${ip}:${port}` : ''}`);

console.log(problems ? `\n${problems} punto(s) necesitan atención.` : '\nTodo en orden.');
process.exit(problems ? 1 : 0);
