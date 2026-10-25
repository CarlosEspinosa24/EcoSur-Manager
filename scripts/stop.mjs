/**
 * Cierra los servidores de desarrollo que hayan quedado abiertos (API en 3000, Expo en 8081),
 * por ejemplo si se cerró una terminal sin detenerlos con Ctrl+C.
 *
 *   npm run stop          → API (3000) y Expo (8081)
 *   npm run local:stop    → solo la API del modo local (opción --api)
 *
 * Solo detiene procesos de EcoSur: en el 3000, el que responde como la API de EcoSur (/health);
 * en el 8081, el que se ejecuta desde esta carpeta del proyecto. Cualquier otro programa en esos
 * puertos se deja como está y se informa.
 *
 * No toca la base de datos (para apagarla: npm run db:stop).
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { API_PORT, METRO_PORT, STOP_FLAG, apiHealth, isProjectCommand, processCommandLine } from './local-common.mjs';

const onlyApi = process.argv.includes('--api');
const PORTS = onlyApi ? [API_PORT] : [API_PORT, METRO_PORT];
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

/** ¿El proceso que escucha en ese puerto es de EcoSur? */
async function isEcosur(port, pid) {
  if (port === API_PORT && ['ok', 'db-down'].includes(await apiHealth(port))) return true;
  return isProjectCommand(processCommandLine(pid));
}

let stopped = 0;
let foreign = 0;
for (const port of PORTS) {
  for (const pid of pidsOnPort(port)) {
    if (!(await isEcosur(port, pid))) {
      console.log(`· Puerto ${port}: lo usa otro programa (proceso ${pid}); no se detiene.`);
      foreign++;
      continue;
    }
    // Avisa a "npm run local" (si está abierto en otra ventana) que la detención es voluntaria.
    if (port === API_PORT) writeFileSync(STOP_FLAG, String(Date.now()));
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
if (foreign) console.log('Si ese programa estorba, ciérralo tú mismo (Administrador de tareas) o cambia de puerto.');
