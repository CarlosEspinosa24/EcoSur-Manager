/**
 * Compila la API y la web para el modo local:  npm run local:build
 * Solo hace falta tras actualizar el código. Se niega si hay un servidor en el puerto 3000,
 * porque recompilar backend/dist detiene la API de "npm run dev" o del modo local.
 */
import { spawnSync } from 'node:child_process';
import { API_PORT, BACKEND, MOBILE, ROOT, dependencyMessage, dependencyState, portInUse } from './local-common.mjs';

const deps = dependencyState([BACKEND, MOBILE]);
if (deps.some((p) => p.state === 'missing')) {
  console.error(`✖ Faltan dependencias de npm:\n${dependencyMessage(deps)}`);
  process.exit(1);
}
if (deps.length) console.log(`⚠ Dependencias desactualizadas (conviene instalarlas antes de compilar):\n${dependencyMessage(deps)}`);

if (await portInUse(API_PORT)) {
  console.error(
    `✖ Hay un servidor en el puerto ${API_PORT} ("npm run dev" o "npm run local").\n` +
      '  Detenlo primero (npm run stop o Ctrl+C) y vuelve a ejecutar npm run local:build.',
  );
  process.exit(1);
}

const steps = [
  ['API (backend)', 'npm run build', BACKEND],
  ['Web', 'node scripts/build-web.mjs', ROOT],
];
for (const [name, cmd, cwd] of steps) {
  console.log(`\n▶ Compilando ${name}…`);
  if (spawnSync(cmd, { cwd, shell: true, stdio: 'inherit' }).status !== 0) {
    console.error(`\n✖ Falló la compilación de ${name}.`);
    process.exit(1);
  }
}
console.log('\n✔ Compilación terminada. Inicia con:  npm run local');
