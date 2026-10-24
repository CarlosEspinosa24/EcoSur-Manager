/**
 * Modo local de EcoSur Manager (uso diario, sin Metro ni Expo Go):  npm run local
 *
 *  1. Comprueba Docker y enciende PostgreSQL (docker compose up -d).
 *  2. Comprueba que el puerto 3000 esté libre y que existan las compilaciones (npm run local:build).
 *  3. Revisa, solo leyendo, que no haya migraciones pendientes (nunca las aplica).
 *  4. Avisa si el último respaldo falló o es antiguo.
 *  5. Arranca la API compilada, que también sirve la web: http://localhost:3000
 *
 * Ctrl+C (o npm run local:stop) detiene la API; la base de datos sigue encendida para los respaldos.
 * No modifica .env: NODE_ENV, WEB_DIR y SWAGGER_ENABLED se definen solo para este proceso.
 */
import { spawn, spawnSync } from 'node:child_process';
import qrcode from 'qrcode-terminal';
import { config as backupConfig, readEnvFile } from './backup-common.mjs';
import { API_PORT, BACKEND, apiHealth, buildState, diskSpace, lastBackup, migrationState, pickLanIp, portInUse, ROOT, STOP_FLAG } from './local-common.mjs';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Docker y PostgreSQL
console.log('▶ Comprobando Docker y PostgreSQL…');
if (spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8' }).status !== 0) {
  fail('Docker no responde. Abre Docker Desktop, espera a que diga "Engine running" y vuelve a intentarlo.');
}
if (!existsSync(join(ROOT, '.env'))) fail('Falta el archivo .env de la raíz (ver .env.example y docs/INSTALLATION.md).');
// Los procesos hijos no reciben el teclado (stdin 'ignore'): ninguno lo necesita y así el lanzador
// funciona igual desde una terminal, en segundo plano o desde una tarea programada.
const QUIET_STDIN = ['ignore', 'inherit', 'inherit'];
if (spawnSync('docker compose up -d', { cwd: ROOT, shell: true, stdio: QUIET_STDIN }).status !== 0) {
  fail('No se pudo iniciar la base de datos con docker compose.');
}
let dbReady = false;
for (let i = 0; i < 30 && !dbReady; i++) {
  dbReady = spawnSync('docker', ['exec', backupConfig.container, 'pg_isready', '-U', backupConfig.dbUser], { encoding: 'utf8' }).status === 0;
  if (!dbReady) await sleep(1000);
}
if (!dbReady) fail('PostgreSQL no respondió en 30 segundos. Revisa Docker Desktop (contenedor ecosur-postgres).');
console.log('✔ PostgreSQL listo');

// 2. Puerto y compilaciones
const port = Number(readEnvFile(join(BACKEND, '.env')).PORT || API_PORT);
if (await portInUse(port)) {
  fail(
    `El puerto ${port} ya está en uso: probablemente está corriendo "npm run dev" u otro servidor.\n` +
      '  Ejecuta  npm run stop  y luego  npm run local  otra vez.',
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
  stdio: QUIET_STDIN,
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
console.log('  Detener: Ctrl+C en esta ventana (o npm run local:stop)');
console.log('──────────────────────────────────────────────────────────────');
if (lanUrl) {
  qrcode.generate(lanUrl, { small: true });
  console.log('  Desde el celular (misma Wi‑Fi): abre la dirección de red o escanea el QR con la cámara.');
  console.log('  Si no carga, puede ser el firewall de Windows (ver docs/LOCAL_MODE.md).\n');
}
