/**
 * Web compilada mínima para probar que la API la sirve. Se importa ANTES que helpers.ts
 * para que WEB_DIR exista cuando se carga la configuración de la app.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const WEB_FIXTURE_DIR = resolve('storage-test', 'web-fixture');
export const INDEX_MARKER = 'ecosur-web-fixture';

mkdirSync(join(WEB_FIXTURE_DIR, '_expo', 'static', 'js'), { recursive: true });
writeFileSync(
  join(WEB_FIXTURE_DIR, 'index.html'),
  `<!doctype html><html><body><div id="root">${INDEX_MARKER}</div></body></html>`,
);
writeFileSync(join(WEB_FIXTURE_DIR, '_expo', 'static', 'js', 'entry.js'), 'console.log("ok");');

process.env.WEB_DIR = WEB_FIXTURE_DIR;
