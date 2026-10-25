/**
 * Pruebas de las utilidades del modo local (funciones puras y de archivos; no tocan Docker, el
 * firewall ni el Programador de tareas).  npm run test:scripts
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import {
  AUTOSTART_MARK, ROOT, autostartLauncherScript, dependencyState, encodePowerShell, firewallRuleScript, isProjectCommand, lastAutostartRun, newestMtime, psLiteral,
  rotateLog, ruleAllows,
} from '../local-common.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'ecosur-scripts-test-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

describe('PowerShell', () => {
  it('psLiteral duplica las comillas simples', () => {
    assert.equal(psLiteral("C:\\Users\\O'Neil\\EcoSur Manager"), "'C:\\Users\\O''Neil\\EcoSur Manager'");
  });

  it('encodePowerShell codifica en UTF-16LE base64 (formato de -EncodedCommand)', () => {
    const script = "Write-Output 'Configuración ✔'";
    assert.equal(Buffer.from(encodePowerShell(script), 'base64').toString('utf16le'), script);
  });
});

describe('firewall', () => {
  it('la regla es entrante, TCP, solo para redes privadas y solo borra la regla con su propio nombre', () => {
    const s = firewallRuleScript('EcoSur Manager API', 3000);
    assert.match(s, /^Get-NetFirewallRule -DisplayName 'EcoSur Manager API' -ErrorAction SilentlyContinue \| Remove-NetFirewallRule; /);
    assert.match(s, /New-NetFirewallRule -DisplayName 'EcoSur Manager API' .*-Direction Inbound -Protocol TCP -LocalPort 3000 -Profile Private -Action Allow/);
    assert.doesNotMatch(s, /Public|Domain|-Profile Any/);
  });

  it('el puerto se fuerza a número (no se puede inyectar texto)', () => {
    assert.match(firewallRuleScript('x', '3000; Remove-NetFirewallRule'), /-LocalPort NaN/);
  });

  it('ruleAllows exige regla activa, en redes privadas y con el puerto', () => {
    const rule = { enabled: 'True', profile: 'Private', ports: '3000' };
    assert.equal(ruleAllows(rule, 3000), true);
    assert.equal(ruleAllows({ ...rule, profile: 'Any' }, 3000), true);
    assert.equal(ruleAllows({ ...rule, profile: 'Domain, Private' }, 3000), true);
    assert.equal(ruleAllows({ ...rule, ports: 'Any' }, 3000), true);
    assert.equal(ruleAllows({ ...rule, ports: '8081' }, 3000), false);
    assert.equal(ruleAllows({ ...rule, ports: '30000' }, 3000), false);
    assert.equal(ruleAllows({ ...rule, profile: 'Public' }, 3000), false);
    assert.equal(ruleAllows({ ...rule, enabled: 'False' }, 3000), false);
    assert.equal(ruleAllows(undefined, 3000), false);
  });
});

describe('arranque automático', () => {
  it('el lanzador arranca local.mjs --autostart sin ventana y con rutas con espacios y apóstrofos', () => {
    const s = autostartLauncherScript('C:\\Program Files\\nodejs\\node.exe', "C:\\Users\\O'Neil\\EcoSur Manager");
    assert.equal(
      s,
      "Start-Process -FilePath 'C:\\Program Files\\nodejs\\node.exe' " +
        "-ArgumentList '\"C:\\Users\\O''Neil\\EcoSur Manager\\scripts\\local.mjs\"','--autostart' " +
        "-WorkingDirectory 'C:\\Users\\O''Neil\\EcoSur Manager' -WindowStyle Hidden",
    );
  });

  const log = (name, text) => {
    const path = join(tmp, name);
    writeFileSync(path, text);
    return path;
  };

  it('lastAutostartRun: null si no hay registro o nunca hubo inicio automático', () => {
    assert.equal(lastAutostartRun(join(tmp, 'no-existe.log')), null);
    assert.equal(lastAutostartRun(log('manual.log', '▶ Iniciando EcoSur Manager…\n')), null);
  });

  it('lastAutostartRun: toma solo el último inicio y distingue correcto, fallido y en curso', () => {
    const first = `${AUTOSTART_MARK} 2026-10-24T14:00:00.000Z =====\n✖ Docker no respondió en 5 minutos.\n`;
    const ok = `${AUTOSTART_MARK} 2026-10-25T14:00:00.000Z =====\n▶ Iniciando…\n  EcoSur Manager — modo local\n`;
    assert.deepEqual(lastAutostartRun(log('ok.log', first + ok)), { when: new Date('2026-10-25T14:00:00.000Z'), state: 'ok' });

    const failed = lastAutostartRun(log('failed.log', ok + first));
    assert.equal(failed.state, 'failed');
    assert.equal(failed.detail, 'Docker no respondió en 5 minutos.');
    assert.equal(failed.when.toISOString(), '2026-10-24T14:00:00.000Z');

    const dup = `${AUTOSTART_MARK} 2026-10-25T15:00:00.000Z =====\n✔ EcoSur Manager ya está en marcha en modo local: http://localhost:3000\n`;
    assert.equal(lastAutostartRun(log('dup.log', dup)).state, 'ok');

    const running = `${AUTOSTART_MARK} 2026-10-25T16:00:00.000Z =====\n▶ Docker no responde: abriendo Docker Desktop…\n`;
    assert.equal(lastAutostartRun(log('running.log', running)).state, 'running');
  });

  it('una caída posterior de la API cuenta como fallo del último inicio', () => {
    const text = `${AUTOSTART_MARK} 2026-10-25T14:00:00.000Z =====\n  EcoSur Manager — modo local\n✖ La API se detuvo inesperadamente (código 1). Revisa los mensajes de arriba.\n`;
    assert.equal(lastAutostartRun(log('crash.log', text)).state, 'failed');
  });

  it('rotateLog renombra el registro solo si supera el tamaño máximo', () => {
    const path = log('local.log', 'x'.repeat(100));
    rotateLog(path, 1000);
    assert.equal(existsSync(path), true);
    rotateLog(path, 50);
    assert.equal(existsSync(path), false);
    assert.equal(existsSync(join(tmp, 'local.old.log')), true);
  });
});

describe('compilaciones y dependencias', () => {
  it('newestMtime ignora las carpetas indicadas (p. ej. el cliente generado de Prisma)', () => {
    const src = join(tmp, 'src');
    mkdirSync(join(src, 'generated'), { recursive: true });
    writeFileSync(join(src, 'app.ts'), '');
    writeFileSync(join(src, 'generated', 'client.ts'), '');
    utimesSync(join(src, 'app.ts'), new Date('2026-01-01'), new Date('2026-01-01'));
    utimesSync(join(src, 'generated', 'client.ts'), new Date('2026-06-01'), new Date('2026-06-01'));
    assert.equal(newestMtime(src), new Date('2026-06-01').getTime());
    assert.equal(newestMtime(src, [join(src, 'generated')]), new Date('2026-01-01').getTime());
  });

  it('dependencyState detecta carpetas sin instalar y lockfiles más nuevos que la instalación', () => {
    const pkg = (name, lockDate, installedDate) => {
      const dir = join(tmp, name);
      mkdirSync(join(dir, 'node_modules'), { recursive: true });
      writeFileSync(join(dir, 'package-lock.json'), '{}');
      utimesSync(join(dir, 'package-lock.json'), lockDate, lockDate);
      if (installedDate) {
        writeFileSync(join(dir, 'node_modules', '.package-lock.json'), '{}');
        utimesSync(join(dir, 'node_modules', '.package-lock.json'), installedDate, installedDate);
      }
      return dir;
    };
    const ok = pkg('ok', new Date('2026-01-01'), new Date('2026-01-02'));
    const stale = pkg('stale', new Date('2026-01-03'), new Date('2026-01-01'));
    const missing = pkg('missing', new Date('2026-01-01'), null);
    assert.deepEqual(
      dependencyState([ok, stale, missing]).map((p) => p.state),
      ['stale', 'missing'],
    );
    assert.equal(dependencyState([ROOT])[0]?.command ?? 'npm ci', 'npm ci');
  });

  it('isProjectCommand reconoce procesos de esta carpeta sin importar mayúsculas ni barras', () => {
    assert.equal(isProjectCommand(`node ${ROOT.toUpperCase()}\\mobile\\node_modules\\expo\\bin\\cli start`), true);
    assert.equal(isProjectCommand(`node ${ROOT.replaceAll('\\', '/')}/mobile/node_modules/expo/bin/cli start`), true);
    assert.equal(isProjectCommand('node C:\\otro-proyecto\\server.js'), false);
  });
});
