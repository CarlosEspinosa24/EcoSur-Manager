/**
 * Arranca todo el entorno de desarrollo con un solo comando:  npm run dev
 *
 *  1. Levanta PostgreSQL (docker compose).
 *  2. Detecta la IP Wi‑Fi de la PC y se la indica a Expo, para que la app (que calcula
 *     la URL de la API a partir de esa IP) y el servidor de Expo usen la misma dirección.
 *  3. Muestra el QR y la dirección exp://… para abrir la app en Expo Go.
 *  4. Arranca la API y Expo en paralelo (Ctrl+C detiene ambos).
 *
 * Si la IP elegida no es la correcta:  $env:DEV_HOST="192.168.1.50"; npm run dev
 */
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import qrcode from 'qrcode-terminal';

const EXPO_PORT = 8081;
const API_PORT = 3000;

function pickLanIp() {
  if (process.env.DEV_HOST) return process.env.DEV_HOST;
  const candidates = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      // Adaptadores virtuales (WSL, Hyper-V, VirtualBox, VMware, Docker) no son alcanzables desde el teléfono.
      if (/vethernet|virtualbox|vmware|hyper-v|docker|wsl|loopback/i.test(name)) continue;
      const score = /wi-?fi|wlan|wireless|inal[aá]mbrica/i.test(name) ? 2 : /ethernet|eth|en\d/i.test(name) ? 1 : 0;
      candidates.push({ name, address: a.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

const portInUse = (port) =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(true));
    s.once('listening', () => s.close(() => resolve(false)));
    s.listen(port, '0.0.0.0');
  });

// 1. Base de datos
console.log('▶ Levantando PostgreSQL (Docker)…');
const db = spawnSync('docker compose up -d', { stdio: 'inherit', shell: true });
if (db.status !== 0) {
  console.error('\n✖ No se pudo iniciar la base de datos. ¿Está abierto Docker Desktop?');
  process.exit(1);
}

// 2. Puertos libres
for (const [port, what] of [[API_PORT, 'la API'], [EXPO_PORT, 'Expo']]) {
  if (await portInUse(port)) {
    console.error(
      `\n✖ El puerto ${port} (${what}) ya está en uso: quedó un servidor abierto de antes.\n` +
        '  Ejecuta  npm run stop  y luego  npm run dev  otra vez.',
    );
    process.exit(1);
  }
}

// 3. IP y QR
const ip = pickLanIp();
if (!ip) {
  console.error('\n✖ No encontré una red Wi‑Fi/Ethernet. Conéctate a una red o define $env:DEV_HOST.');
  process.exit(1);
}
const expUrl = `exp://${ip}:${EXPO_PORT}`;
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
