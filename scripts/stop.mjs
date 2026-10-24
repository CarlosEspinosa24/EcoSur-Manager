/**
 * Cierra los servidores de desarrollo que hayan quedado abiertos (API en 3000, Expo en 8081),
 * por ejemplo si se cerró una terminal sin detenerlos con Ctrl+C.
 *
 *   npm run stop          → API (3000) y Expo (8081)
 *   npm run local:stop    → solo la API del modo local (opción --api)
 *
 * No toca la base de datos (para apagarla: npm run db:stop).
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { STOP_FLAG } from './local-common.mjs';

const onlyApi = process.argv.includes('--api');
const PORTS = onlyApi ? [3000] : [3000, 8081];
// Avisa a "npm run local" (si está abierto en otra ventana) que la detención es voluntaria.
if (onlyApi) writeFileSync(STOP_FLAG, String(Date.now()));
const isWindows = process.platform === 'win32';

function pidsOnPort(port) {
  try {
    if (isWindows) {
      const out = execSync(`netstat -ano -p tcp | findstr LISTENING | findstr :${port}`, { encoding: 'utf8' });
      return [
        ...new Set(
          out
            .split(/\r?\n/)
            .map((l) => l.trim().split(/\s+/))
            .filter((cols) => cols[1]?.endsWith(`:${port}`))
            .map((cols) => cols[cols.length - 1]),
        ),
      ].filter((pid) => pid && pid !== '0');
    }
    return execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    return []; // nada escuchando en ese puerto
  }
}

let stopped = 0;
for (const port of PORTS) {
  for (const pid of pidsOnPort(port)) {
    try {
      execSync(isWindows ? `taskkill /PID ${pid} /T /F` : `kill -9 ${pid}`, { stdio: 'ignore' });
      console.log(`✔ Puerto ${port}: proceso ${pid} detenido`);
      stopped++;
    } catch {
      console.log(`✖ Puerto ${port}: no se pudo detener el proceso ${pid}`);
    }
  }
}
if (onlyApi) {
  console.log(stopped ? 'Listo. EcoSur Manager detenido; la base de datos sigue encendida.' : 'EcoSur Manager no estaba corriendo.');
} else {
  console.log(stopped ? 'Listo. Ya puedes ejecutar: npm run dev' : 'No había servidores de EcoSur abiertos.');
}
