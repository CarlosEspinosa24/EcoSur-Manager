/**
 * Programa el respaldo diario en el Programador de tareas de Windows.
 *
 *   npm run backup:schedule                 → todos los días a las 20:00
 *   npm run backup:schedule -- --hora 14:30 → a otra hora
 *   npm run backup:schedule -- --estado     → muestra la última y la próxima ejecución
 *   npm run backup:schedule -- --quitar     → elimina la tarea programada
 *
 * Si la PC estaba apagada a esa hora, el respaldo se hace en cuanto se encienda
 * (opción "StartWhenAvailable"). Requiere que Docker Desktop esté abierto.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './backup-common.mjs';

const TASK = 'EcoSur Manager - Respaldo diario';
const args = process.argv.slice(2);

if (process.platform !== 'win32') {
  console.error('Este script es para Windows. En Linux usa cron con: node scripts/backup.mjs');
  process.exit(1);
}

const q = (s) => `'${s.replace(/'/g, "''")}'`; // cadena literal de PowerShell

function powershell(script) {
  const utf8 = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; '; // acentos correctos en la salida
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', utf8 + script], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`✖ ${(r.stderr || r.stdout).trim()}`);
    process.exit(1);
  }
  return r.stdout.trim();
}

if (args.includes('--quitar')) {
  powershell(`Unregister-ScheduledTask -TaskName ${q(TASK)} -Confirm:$false`);
  console.log(`✔ Tarea "${TASK}" eliminada. Los respaldos ya hechos no se tocaron.`);
} else if (args.includes('--estado')) {
  console.log(
    powershell(
      `$i = Get-ScheduledTaskInfo -TaskName ${q(TASK)}; ` +
        `"Última ejecución: $($i.LastRunTime)  (resultado: $($i.LastTaskResult); 0 = correcto)"; ` +
        `"Próxima ejecución: $($i.NextRunTime)"`,
    ),
  );
} else {
  const i = args.indexOf('--hora');
  const hour = i >= 0 ? args[i + 1] : '20:00';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hour ?? '')) {
    console.error('✖ Hora no válida. Usa el formato HH:MM, por ejemplo 20:00');
    process.exit(1);
  }
  const script = join(ROOT, 'scripts', 'backup.mjs');
  powershell(
    [
      `$action = New-ScheduledTaskAction -Execute ${q(process.execPath)} -Argument ${q(`"${script}"`)} -WorkingDirectory ${q(ROOT)}`,
      `$trigger = New-ScheduledTaskTrigger -Daily -At ${q(hour)}`,
      `$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)`,
      `Register-ScheduledTask -TaskName ${q(TASK)} -Action $action -Trigger $trigger -Settings $settings -Description ${q('Respaldo diario de la base de datos de EcoSur Manager (scripts/backup.mjs)')} -Force | Out-Null`,
    ].join('; '),
  );
  console.log(`✔ Respaldo diario programado a las ${hour} (tarea "${TASK}").`);
  console.log('  Si la PC está apagada a esa hora, se hará al encenderla. Docker Desktop debe estar abierto.');
  console.log('  Ver estado: npm run backup:schedule -- --estado');
}
