/**
 * Compila la versión web de la app para que la sirva la API (modo local):
 *
 *   npm run build:web
 *
 * Resultado: mobile/web-build/ (ignorada por Git). La URL de la API se fuerza a "auto" para que
 * la web use la misma dirección desde la que se abre (http://localhost:3000 o http://IP:3000),
 * aunque mobile/.env tenga otra URL configurada.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '..', 'mobile');
console.log('▶ Compilando la web (puede tardar uno o dos minutos)…');
const r = spawnSync('npx expo export --platform web --output-dir web-build --clear', {
  cwd: mobile,
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, EXPO_PUBLIC_API_URL: 'auto', CI: '1' },
});
if (r.status !== 0) {
  console.error('\n✖ La compilación web falló.');
  process.exit(r.status ?? 1);
}
console.log(`\n✔ Web compilada en ${join(mobile, 'web-build')}`);
