/**
 * Permite en el Firewall de Windows que los teléfonos de la red Wi‑Fi lleguen a EcoSur Manager:
 *
 *   npm run firewall                 → crea la regla "EcoSur Manager API" (puerto de la API, 3000)
 *   npm run firewall -- --expo       → además, la de Metro (8081) para Expo Go en desarrollo
 *   npm run firewall -- --estado     → muestra las reglas de EcoSur y el tipo de red (no cambia nada)
 *   npm run firewall -- --quitar     → elimina solo las reglas de EcoSur
 *
 * Las reglas valen solo para redes **privadas** (casa, negocio): en una Wi‑Fi pública el puerto sigue
 * cerrado. Crear o quitar reglas necesita permisos de administrador: Windows muestra su aviso (UAC).
 * Nunca modifica reglas que no sean de EcoSur.
 */
import { join } from 'node:path';
import { readEnvFile } from './backup-common.mjs';
import { API_PORT, BACKEND, FIREWALL_RULES, METRO_PORT, encodePowerShell, firewallRuleScript, firewallState, powershell, psLiteral, ruleAllows } from './local-common.mjs';

const args = process.argv.slice(2);
const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};

if (process.platform !== 'win32') fail('Este script es para el Firewall de Windows. En Linux/macOS abre el puerto con la herramienta del sistema.');

const port = Number(readEnvFile(join(BACKEND, '.env')).PORT || API_PORT);
const wanted = [{ ...FIREWALL_RULES.api, port }];
if (args.includes('--expo')) wanted.push({ ...FIREWALL_RULES.metro, port: METRO_PORT });

/** Ejecuta un script como administrador: directamente si ya lo es; si no, con el aviso de Windows (UAC). */
function runAsAdmin(script) {
  const guarded = `$ErrorActionPreference = 'Stop'; try { ${script}; exit 0 } catch { exit 1 }`;
  const isAdmin = powershell('([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)').out === 'True';
  if (isAdmin) return powershell(guarded).ok ? null : 'Windows rechazó el cambio en el firewall.';
  console.log('  Windows pedirá permiso de administrador: acepta el aviso para continuar.');
  const r = powershell(
    `try { $p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden ` +
      `-ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand',${psLiteral(encodePowerShell(guarded))}; exit $p.ExitCode } catch { exit 1223 }`,
    300_000,
  );
  if (r.ok) return null;
  return r.code === 1223 ? 'No se concedió el permiso de administrador (se canceló el aviso de Windows). No se cambió nada.' : 'Windows rechazó el cambio en el firewall.';
}

function printState(state) {
  for (const rule of Object.values(FIREWALL_RULES)) {
    const found = state.rules.find((r) => r.name === rule.name);
    const p = rule === FIREWALL_RULES.api ? port : METRO_PORT;
    if (!found) console.log(`· ${rule.name}: no existe (${rule.what}, puerto ${p})`);
    else console.log(`${ruleAllows(found, p) ? '✔' : '⚠'} ${rule.name}: puerto ${found.ports} · redes ${found.profile} · ${found.enabled === 'True' ? 'activa' : 'DESACTIVADA'}`);
  }
  for (const net of state.networks) {
    console.log(`${net.category === 'Public' ? '⚠' : '✔'} Red "${net.name}": ${net.category === 'Public' ? 'PÚBLICA (las reglas de EcoSur no aplican aquí)' : net.category === 'Private' ? 'privada' : net.category}`);
  }
  if (state.networks.some((n) => n.category === 'Public')) {
    console.log('  Si es la red de tu casa o negocio, márcala como privada: Configuración → Red e Internet → la red → Tipo de perfil de red → Privada.');
  }
}

const state = firewallState();
if (!state) fail('No se pudo consultar el Firewall de Windows.');

if (args.includes('--estado')) {
  printState(state);
  process.exit(0);
}

if (args.includes('--quitar')) {
  const ours = Object.values(FIREWALL_RULES).filter((rule) => state.rules.some((r) => r.name === rule.name));
  if (!ours.length) {
    console.log('No hay reglas de EcoSur Manager en el firewall. No se cambió nada.');
    process.exit(0);
  }
  const error = runAsAdmin(ours.map((r) => `Get-NetFirewallRule -DisplayName ${psLiteral(r.name)} | Remove-NetFirewallRule`).join('; '));
  if (error) fail(error);
  console.log(`✔ Reglas eliminadas: ${ours.map((r) => r.name).join(', ')}. Las demás reglas del firewall no se tocaron.`);
  process.exit(0);
}

const missing = wanted.filter((w) => !ruleAllows(state.rules.find((r) => r.name === w.name), w.port));
if (!missing.length) {
  console.log('✔ El firewall ya permite EcoSur Manager en redes privadas. No se cambió nada.');
} else {
  console.log(`▶ Creando: ${missing.map((m) => `${m.name} (TCP ${m.port}, solo redes privadas)`).join(', ')}`);
  const error = runAsAdmin(missing.map((m) => firewallRuleScript(m.name, m.port)).join('; '));
  if (error) fail(error);
  const after = firewallState();
  if (!after || missing.some((m) => !ruleAllows(after.rules.find((r) => r.name === m.name), m.port))) {
    fail('Windows aceptó el cambio, pero la regla no aparece. Revisa "Firewall de Windows Defender con seguridad avanzada".');
  }
  console.log('✔ Listo.');
}
printState(firewallState() ?? state);
console.log('\n  Prueba desde el navegador del teléfono (misma Wi‑Fi): http://IP-de-la-PC:' + port + '/api/v1/health');
