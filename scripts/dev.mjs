/**
 * Arranca todo el entorno de desarrollo (Expo Go) con un solo comando:  npm run dev
 *
 *  1. Comprueba las dependencias de npm y enciende PostgreSQL (sin recrear el contenedor).
 *  2. Detecta la IP Wi‑Fi de la PC y se la indica a Expo, para que la app (que calcula
 *     la URL de la API a partir de esa IP) y el servidor de Expo usen la misma dirección.
 *  3. Muestra el QR y la dirección exp://… para abrir la app en Expo Go.
 *  4. Arranca la API y Expo en paralelo (Ctrl+C detiene ambos).
 *
 * Si la IP elegida no es la correcta:  $env:DEV_HOST="192.168.1.50"; npm run dev
 */
import { spawn } from 'node:child_process';
import { config as backupConfig } from './backup-common.mjs';
import { API_PORT, METRO_PORT, dependencyMessage, dependencyState, ensureDatabase, pickLanIp, portInUse } from './local-common.mjs';

const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};

// 1. Dependencias y base de datos
const deps = dependencyState();
if (deps.some((p) => p.state === 'missing')) fail(`Faltan dependencias de npm:\n${dependencyMessage(deps)}`);
if (deps.length) console.log(`⚠ Dependencias desactualizadas:\n${dependencyMessage(deps)}`);
const { default: qrcode } = await import('qrcode-terminal'); // después de comprobar que está instalado

console.log('▶ Comprobando Docker y PostgreSQL…');
const dbError = await ensureDatabase(backupConfig);
if (dbError) fail(dbError);
console.log('✔ PostgreSQL listo');

// 2. Puertos libres
for (const [port, what] of [[API_PORT, 'la API'], [METRO_PORT, 'Expo']]) {
  if (await portInUse(port)) {
    fail(
      `El puerto ${port} (${what}) ya está en uso: quedó un servidor abierto de antes o está corriendo "npm run local".\n` +
        '  Ejecuta  npm run stop  y luego  npm run dev  otra vez.',
    );
  }
}

// 3. IP y QR
const ip = pickLanIp();
if (!ip) fail('No encontré una red Wi‑Fi/Ethernet. Conéctate a una red o define $env:DEV_HOST.');
const expUrl = `exp://${ip}:${METRO_PORT}`;
console.log('\n──────────────────────────────────────────────────────────────');
console.log('  EcoSur Manager — modo desarrollo');
console.log(`  App (Expo Go):   ${expUrl}`);
console.log(`  API:             http://${ip}:${API_PORT}/api/v1/health`);
console.log(`  Swagger:         http://localhost:${API_PORT}/api/docs`);
console.log('──────────────────────────────────────────────────────────────');
qrcode.generate(expUrl, { small: true });
console.log('  Android: abre Expo Go → "Scan QR code" (no la cámara) o "Enter URL manually".');
console.log('  iPhone:  escanea con la Cámara (con Expo Go instalado).');
console.log('  El teléfono debe estar en la misma Wi‑Fi. Espera a que la API diga "API escuchando…".\n');

// 4. API + Expo
const child = spawn(
  'npx concurrently --names API,APP --prefix-colors green,magenta --kill-others "npm:api" "npm:app"',
  {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, REACT_NATIVE_PACKAGER_HOSTNAME: ip },
  },
);
child.on('exit', (code) => process.exit(code ?? 0));
