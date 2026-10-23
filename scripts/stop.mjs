/**
 * Cierra los servidores de desarrollo que hayan quedado abiertos (API en 3000, Expo en 8081),
 * por ejemplo si se cerró una terminal sin detenerlos con Ctrl+C.
 *
 *   npm run stop
 *
 * No toca la base de datos (para apagarla: npm run db:stop).
 */
import { execSync } from 'node:child_process';

const PORTS = [3000, 8081];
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
console.log(stopped ? 'Listo. Ya puedes ejecutar: npm run dev' : 'No había servidores de EcoSur abiertos.');
