/**
 * Arranque automático de EcoSur Manager al iniciar sesión en Windows (Programador de tareas):
 *
 *   npm run local:autostart                 → crea la tarea (no necesita administrador)
 *   npm run local:autostart -- --estado     → muestra si está activa y cómo fue el último arranque
 *   npm run local:autostart -- --probar     → ejecuta la tarea ahora, sin cerrar sesión
 *   npm run local:autostart -- --quitar     → elimina la tarea
 *
 * La tarea ejecuta `node scripts/local.mjs --autostart` sin ventana, 30 s después de iniciar sesión.
 * Hace las mismas comprobaciones que `npm run local` (nunca aplica migraciones), abre Docker Desktop
 * si hace falta y escribe todo en logs/local.log. Se detiene con `npm run local:stop`.
 */
import { join } from 'node:path';
import {
  AUTOSTART_TASK, LOCAL_LOG, ROOT, apiHealth, autostartLauncherScript, autostartState, buildState, encodePowerShell, lastAutostartRun, powershell, psLiteral,
} from './local-common.mjs';

const args = process.argv.slice(2);
const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};
const fmt = (d) => d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

if (process.platform !== 'win32') fail('Este script es para Windows. En Linux usa un servicio de systemd con: node scripts/local.mjs --autostart');

function printState() {
  const task = autostartState();
  if (!task) fail('No se pudo consultar el Programador de tareas.');
  if (!task.registered) console.log('· Arranque automático: no configurado (npm run local:autostart)');
  else console.log(`${task.enabled ? '✔' : '⚠'} Arranque automático: ${task.enabled ? 'activo al iniciar sesión' : 'DESACTIVADO en el Programador de tareas'}`);
  const run = lastAutostartRun();
  if (run) {
    const text = { ok: 'EcoSur arrancó correctamente', failed: `FALLÓ: ${run.detail}`, running: 'empezó, sin resultado todavía (Docker o la API aún arrancando)' }[run.state];
    console.log(`${run.state === 'ok' ? '✔' : run.state === 'failed' ? '✖' : '·'} Último arranque: ${fmt(run.when)} · ${text}`);
  }
  console.log(`  Registro: ${LOCAL_LOG}`);
}

if (args.includes('--estado')) {
  printState();
  process.exit(0);
}

if (args.includes('--quitar')) {
  if (!autostartState()?.registered) {
    console.log('El arranque automático no estaba configurado. No se cambió nada.');
    process.exit(0);
  }
  const r = powershell(`Unregister-ScheduledTask -TaskName ${psLiteral(AUTOSTART_TASK)} -Confirm:$false`);
  if (!r.ok) fail(`No se pudo eliminar la tarea: ${r.err}`);
  console.log(`✔ Tarea "${AUTOSTART_TASK}" eliminada. Si EcoSur está corriendo, sigue así hasta que lo detengas (npm run local:stop).`);
  process.exit(0);
}

if (args.includes('--probar')) {
  if (!autostartState()?.registered) fail('Primero crea la tarea:  npm run local:autostart');
  if ((await apiHealth()) === 'ok') console.log('· EcoSur ya está en marcha: la tarea lo comprobará y no arrancará otra copia.');
  const r = powershell(`Start-ScheduledTask -TaskName ${psLiteral(AUTOSTART_TASK)}`);
  if (!r.ok) fail(`No se pudo ejecutar la tarea: ${r.err}`);
  console.log('▶ Tarea ejecutada. EcoSur arranca en segundo plano (puede tardar hasta un minuto).');
  console.log('  Comprueba con:  npm run status   ·   Registro: ' + LOCAL_LOG);
  process.exit(0);
}

// Crear (o actualizar) la tarea
const builds = buildState();
if (builds.api === 'missing' || builds.web === 'missing') fail('Primero compila EcoSur:  npm run local:build');

const launcher = encodePowerShell(autostartLauncherScript());
const r = powershell(
  [
    `$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ${psLiteral(`-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ${launcher}`)} -WorkingDirectory ${psLiteral(ROOT)}`,
    `$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\\$env:USERNAME"`,
    `$trigger.Delay = 'PT30S'`, // deja que la red y Docker Desktop empiecen a arrancar
    `$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)`,
    `Register-ScheduledTask -TaskName ${psLiteral(AUTOSTART_TASK)} -Action $action -Trigger $trigger -Settings $settings ` +
      `-Description ${psLiteral(`Arranca EcoSur Manager al iniciar sesión, sin ventana: node "${join(ROOT, 'scripts', 'local.mjs')}" --autostart. Registro en ${LOCAL_LOG}. Creada con npm run local:autostart.`)} -Force | Out-Null`,
  ].join('; '),
);
if (!r.ok) fail(`No se pudo crear la tarea: ${r.err}`);
console.log(`✔ Arranque automático configurado (tarea "${AUTOSTART_TASK}").`);
console.log('  Al iniciar sesión en Windows, EcoSur arranca solo en unos segundos (sin ventana).');
console.log('  Si Docker Desktop no está abierto, la tarea lo abre y lo espera hasta 5 minutos.');
console.log('  Probar ahora: npm run local:autostart -- --probar   ·   Estado: npm run status');
