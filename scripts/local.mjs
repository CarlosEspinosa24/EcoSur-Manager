/**
 * Modo local de EcoSur Manager (uso diario, sin Metro ni Expo Go):  npm run local
 *
 *  1. Comprueba las dependencias de npm, Docker y enciende PostgreSQL (sin recrear el contenedor).
 *  2. Comprueba que el puerto 3000 esté libre (si EcoSur ya está en marcha, lo indica y no arranca
 *     otra copia) y que existan las compilaciones (npm run local:build).
 *  3. Revisa, solo leyendo, que no haya migraciones pendientes (nunca las aplica).
 *  4. Avisa si el último respaldo falló o es antiguo.
 *  5. Arranca la API compilada, que también sirve la web: http://localhost:3000
 *
 * Ctrl+C (o npm run local:stop) detiene la API; la base de datos sigue encendida para los respaldos.
 * No modifica .env: NODE_ENV, WEB_DIR y SWAGGER_ENABLED se definen solo para este proceso.
 *
 * Con --autostart (lo usa la tarea de "npm run local:autostart" al iniciar sesión en Windows) no hay
 * ventana: los mensajes van a logs/local.log y, si Docker aún no responde, abre Docker Desktop y lo
 * espera hasta 5 minutos.
 */
import { spawn } from 'node:child_process';
import { config as backupConfig, readEnvFile } from './backup-common.mjs';
import {
  API_PORT, AUTOSTART_MARK, BACKEND, LOCAL_LOG, LOG_DIR, STOP_FLAG, apiHealth, buildState, dependencyMessage, dependencyState, diskSpace,
  ensureDatabase, lastBackup, migrationState, pickLanIp, portInUse, rotateLog, servesWeb, waitForDocker,
} from './local-common.mjs';
import { existsSync, mkdirSync, openSync, rmSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'node:util';

// Los procesos hijos no reciben el teclado (stdin 'ignore'): ninguno lo necesita y así el lanzador
// funciona igual desde una terminal, en segundo plano o desde una tarea programada.
let STDIO = ['ignore', 'inherit', 'inherit'];
const AUTOSTART = process.argv.includes('--autostart');
if (AUTOSTART) {
  mkdirSync(LOG_DIR, { recursive: true });
  rotateLog(LOCAL_LOG);
  const fd = openSync(LOCAL_LOG, 'a');
  console.log = console.error = console.warn = (...args) => writeSync(fd, `${format(...args)}\n`); // síncrono: nada se pierde con process.exit
  STDIO = ['ignore', fd, fd];
  console.log(`\n${AUTOSTART_MARK} ${new Date().toISOString()} =====`);
}

const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Dependencias, Docker y PostgreSQL
// La web se sirve compilada, así que aquí no hace falta mobile/node_modules (solo para local:build).
const deps = dependencyState().filter((p) => p.name !== 'mobile');
if (deps.some((p) => p.state === 'missing')) fail(`Faltan dependencias de npm:\n${dependencyMessage(deps)}`);
if (deps.length) console.log(`⚠ Dependencias desactualizadas:\n${dependencyMessage(deps)}`);
const { default: qrcode } = await import('qrcode-terminal'); // después de comprobar que está instalado
if (!existsSync(join(BACKEND, '.env'))) fail('Falta el archivo backend/.env (ver backend/.env.example y docs/INSTALLATION.md).');

// Mismo orden que la API (NestJS): la variable de entorno PORT tiene prioridad sobre backend/.env.
const port = Number(process.env.PORT || readEnvFile(join(BACKEND, '.env')).PORT || API_PORT);
if ((await apiHealth(port)) === 'ok') {
  // No se arranca una segunda copia.
  if (await servesWeb(port)) {
    console.log(`✔ EcoSur Manager ya está en marcha en modo local: http://localhost:${port}`);
    const ip = pickLanIp();
    if (ip) console.log(`  En la red Wi‑Fi: http://${ip}:${port}  ·  Detener: npm run local:stop`);
    process.exit(0);
  }
  fail(`La API de desarrollo ("npm run dev") ya usa el puerto ${port}. Detenla con  npm run stop  y vuelve a ejecutar  npm run local.`);
}

console.log('▶ Comprobando Docker y PostgreSQL…');
if (AUTOSTART && !(await waitForDocker({ log: console.log }))) {
  fail('Docker no respondió en 5 minutos. Abre Docker Desktop y ejecuta  npm run local.');
}
const dbError = await ensureDatabase(backupConfig, STDIO);
if (dbError) fail(dbError);
console.log('✔ PostgreSQL listo');

// 2. Puerto y compilaciones
if (await portInUse(port)) {
  fail(
    `El puerto ${port} ya está en uso por otro programa (no responde como EcoSur Manager).\n` +
      '  Ciérralo (o, si es un servidor de EcoSur que quedó colgado, ejecuta  npm run stop) y vuelve a ejecutar  npm run local.',
  );
}
const builds = buildState();
if (builds.api === 'missing' || builds.web === 'missing') {
  fail('Falta compilar la API o la web. Ejecuta  npm run local:build  (solo hace falta tras actualizar el código).');
}
if (builds.api === 'stale') console.log('⚠ La API compilada es más antigua que el código. Si actualizaste el programa, ejecuta npm run local:build.');
if (builds.web === 'stale') console.log('⚠ La web compilada es más antigua que el código. Si actualizaste el programa, ejecuta npm run local:build.');

// 3. Migraciones (solo lectura)
const migrations = migrationState();
if (migrations.state === 'pending') {
  fail(
    'La base de datos tiene migraciones pendientes (cambios de estructura del programa nuevo).\n' +
      '  1) Haz un respaldo:        npm run backup\n' +
      '  2) Aplica las migraciones: npm --prefix backend run prisma:deploy\n' +
      '  3) Inicia otra vez:        npm run local',
  );
}
if (migrations.state === 'error') fail(`No se pudo revisar el estado de las migraciones:\n${migrations.out.trim().split('\n').slice(-5).join('\n')}`);
console.log('✔ Estructura de la base al día');

// 4. Respaldos
const backup = lastBackup(backupConfig.backupDir);
if (!backup) console.log('⚠ No hay registro de respaldos. Ejecuta  npm run backup  y prográmalo con  npm run backup:schedule.');
else if (!backup.ok) console.log(`⚠ El último respaldo FALLÓ (${backup.when.toLocaleString('es-MX')}). Revisa ${join(backupConfig.backupDir, 'respaldos.log')}`);
else if (Date.now() - backup.when.getTime() > 48 * 3600 * 1000) console.log(`⚠ El último respaldo correcto tiene más de 2 días (${backup.when.toLocaleString('es-MX')}).`);
else console.log(`✔ Último respaldo correcto: ${backup.when.toLocaleString('es-MX')}`);

const disk = diskSpace();
if (disk.level !== 'ok') {
  console.log(`⚠ Quedan ${disk.freeGb.toFixed(1)} GB libres en el disco. Con poco espacio pueden fallar la base de datos y los respaldos: libera espacio.`);
}

// 5. API compilada (sirve también la web)
console.log('▶ Iniciando EcoSur Manager…\n');
rmSync(STOP_FLAG, { force: true });
const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: BACKEND, // mismo backend/.env y misma carpeta de archivos (STORAGE_DIR relativo) que siempre
  stdio: STDIO,
  env: { ...process.env, NODE_ENV: 'production', WEB_DIR: '../mobile/web-build', SWAGGER_ENABLED: 'false' },
});
let stopping = false;
api.on('exit', (code, signal) => {
  if (existsSync(STOP_FLAG)) {
    stopping = true; // detenido con npm run local:stop
    rmSync(STOP_FLAG, { force: true });
  }
  if (stopping) {
    console.log('\n✔ EcoSur Manager detenido. La base de datos sigue encendida (para apagarla: npm run db:stop).');
    process.exit(0);
  }
  fail(`La API se detuvo inesperadamente (código ${code ?? signal}). Revisa los mensajes de arriba.`);
});
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(sig, () => {
    stopping = true;
    api.kill('SIGINT');
  });
}

let health = 'off';
for (let i = 0; i < 60 && health !== 'ok'; i++) {
  await sleep(500);
  health = await apiHealth(port);
}
if (health !== 'ok') {
  stopping = true;
  api.kill('SIGINT');
  fail(`La API no respondió correctamente (estado: ${health}).`);
}

const ip = pickLanIp();
const lanUrl = ip ? `http://${ip}:${port}` : null;
console.log('\n──────────────────────────────────────────────────────────────');
console.log('  EcoSur Manager — modo local');
console.log(`  En esta PC:      http://localhost:${port}`);
if (lanUrl) {
  console.log(`  En la red Wi‑Fi: ${lanUrl}`);
  console.log(`  App Android:     en "Servidor" escribe  ${ip}:${port}`);
}
console.log(AUTOSTART ? '  Detener: npm run local:stop' : '  Detener: Ctrl+C en esta ventana (o npm run local:stop)');
console.log('──────────────────────────────────────────────────────────────');
if (lanUrl && !AUTOSTART) {
  qrcode.generate(lanUrl, { small: true });
  console.log('  Desde el celular (misma Wi‑Fi): abre la dirección de red o escanea el QR con la cámara.');
  console.log('  Si no carga, revisa el firewall:  npm run firewall -- --estado  (ver docs/LOCAL_MODE.md).\n');
}
