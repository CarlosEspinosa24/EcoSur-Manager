/**
 * Compila el APK de Android de EcoSur Manager (instalable, no necesita Metro):  npm run apk:build
 *
 * Requisitos (Windows): Android SDK con NDK (Android Studio), JDK 17 o 21 y el proyecto en una ruta
 * corta FUERA de OneDrive (p. ej. C:\dev\ecosur): la compilación C++ crea rutas muy largas.
 *
 * Pasos: comprobaciones → expo prebuild (mobile/android, ignorada por Git) → ajustes de compilación
 * → gradlew assembleRelease → copia el APK a apk/ (ignorada por Git) y lo verifica.
 *
 * El APK queda firmado con la llave de depuración de Android: sirve para instalarlo en los teléfonos
 * del negocio, no para publicarlo en Google Play. La dirección del servidor no va incluida: se
 * escribe en la app ("Servidor" en el inicio de sesión), así que no hay que recompilar si cambia la IP.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statfsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'mobile');
const ANDROID = join(MOBILE, 'android');
const isWindows = process.platform === 'win32';
const EXPO_DEFAULT_NDK = '27.1.12297006'; // el que pide Expo SDK 58 si no se declara otro
const MAX_MOBILE_PATH = 40;

const fail = (message) => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};
const step = (message) => console.log(`\n▶ ${message}`);

// ── 1. Comprobaciones ────────────────────────────────────────────────────────
step('Comprobando requisitos…');

if (isWindows && (MOBILE.length > MAX_MOBILE_PATH || /onedrive/i.test(MOBILE))) {
  fail(
    `La carpeta del proyecto es demasiado larga o está en OneDrive:\n  ${MOBILE}\n` +
      '  Compila desde una copia en una ruta corta, por ejemplo:\n' +
      '    git clone https://github.com/CarlosEspinosa24/EcoSur-Manager.git C:\\dev\\ecosur\n' +
      '    cd C:\\dev\\ecosur\\mobile && npm ci && cd .. && npm run apk:build',
  );
}

const freeGb = (() => {
  const s = statfsSync(ROOT);
  return (s.bavail * s.bsize) / 1024 ** 3;
})();
if (freeGb < 8) fail(`Quedan ${freeGb.toFixed(1)} GB libres; compilar el APK necesita unos 8 GB.`);

const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'Android', 'Sdk')]
  .filter(Boolean)
  .find((p) => existsSync(join(p, 'platforms')));
if (!sdk) fail('No encontré el Android SDK. Instala Android Studio (incluye el SDK) o define ANDROID_HOME.');

/** Versión mayor de un JDK (17, 21…) o 0 si no funciona. */
function jdkMajor(home) {
  const java = join(home, 'bin', isWindows ? 'java.exe' : 'java');
  if (!existsSync(java)) return 0;
  const r = spawnSync(java, ['-version'], { encoding: 'utf8' });
  const m = `${r.stderr}${r.stdout}`.match(/version "(\d+)/);
  return m ? Number(m[1]) : 0;
}
const jdkCandidates = [process.env.JAVA_HOME];
for (const base of ['C:/Program Files/Java', 'C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Microsoft']) {
  if (existsSync(base)) for (const d of readdirSync(base)) if (/^jdk-?(17|21)/i.test(d)) jdkCandidates.push(join(base, d));
}
jdkCandidates.push('C:/Program Files/Android/Android Studio/jbr');
const javaHome = jdkCandidates.filter(Boolean).find((h) => [17, 21].includes(jdkMajor(h)));
if (!javaHome) fail('Se necesita un JDK 17 o 21 (Android no compila con otras versiones). Instálalo o define JAVA_HOME.');

/** NDK: el que pide Expo si está completo; si no, el más reciente instalado (27 o superior). */
const ndkDir = join(sdk, 'ndk');
const installedNdks = existsSync(ndkDir)
  ? readdirSync(ndkDir).filter((v) => existsSync(join(ndkDir, v, 'source.properties')))
  : [];
const byVersion = (a, b) => b.localeCompare(a, undefined, { numeric: true });
const ndk = installedNdks.includes(EXPO_DEFAULT_NDK) ? EXPO_DEFAULT_NDK : installedNdks.filter((v) => Number(v.split('.')[0]) >= 27).sort(byVersion)[0];
if (!ndk) fail(`No hay un NDK instalado. Instala el NDK ${EXPO_DEFAULT_NDK} desde Android Studio (SDK Manager → SDK Tools).`);

if (!existsSync(join(MOBILE, 'node_modules'))) fail('Faltan las dependencias de la app: ejecuta  cd mobile && npm ci');

console.log(`  Proyecto: ${ROOT}`);
console.log(`  SDK:      ${sdk}`);
console.log(`  JDK:      ${javaHome} (${jdkMajor(javaHome)})`);
console.log(`  NDK:      ${ndk}${ndk === EXPO_DEFAULT_NDK ? '' : ` (Expo pide ${EXPO_DEFAULT_NDK}; se usa el instalado)`}`);
console.log(`  Espacio:  ${freeGb.toFixed(1)} GB libres`);

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  PATH: `${join(javaHome, 'bin')}${isWindows ? ';' : ':'}${process.env.PATH}`,
  NODE_ENV: 'production',
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'auto',
  CI: '1',
};

// ── 2. Proyecto nativo (expo prebuild) ──────────────────────────────────────
step('Generando el proyecto Android (expo prebuild)…');
const packageJson = readFileSync(join(MOBILE, 'package.json'));
const prebuild = spawnSync('npx expo prebuild --platform android --no-install', { cwd: MOBILE, env, shell: true, stdio: 'inherit' });
// prebuild cambia los scripts "android"/"ios" de package.json; se deja como estaba.
writeFileSync(join(MOBILE, 'package.json'), packageJson);
if (prebuild.status !== 0) fail('expo prebuild falló.');

// ── 3. Ajustes de compilación (en mobile/android, que se regenera en cada compilación) ──
const MARK = '[EcoSur build-apk]';
// NDK: Expo usa el 27.1 salvo que se declare otro antes de aplicar su plugin.
const buildGradle = join(ANDROID, 'build.gradle');
const gradle = readFileSync(buildGradle, 'utf8');
if (!gradle.includes(MARK)) {
  writeFileSync(
    buildGradle,
    gradle.replace('apply plugin: "expo-root-project"', `ext.ndkVersion = "${ndk}" // ${MARK} NDK instalado en esta PC\napply plugin: "expo-root-project"`),
  );
}
// Windows: ninja (CMake 3.22 del SDK) no admite rutas de más de 260 caracteres. Con esta propiedad
// de Expo, CMake acorta con un hash las rutas de archivos objeto que superen 250 caracteres.
const gradleProps = join(ANDROID, 'gradle.properties');
const props = readFileSync(gradleProps, 'utf8');
if (!props.includes(MARK)) {
  writeFileSync(gradleProps, `${props.trimEnd()}\n\n# ${MARK} rutas de objeto C++ cortas (límite de 260 caracteres de Windows)\nexpo.android.cmakeObjectPathMax=250\n`);
}
writeFileSync(join(ANDROID, 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}\n`);

// ── 4. Compilación ───────────────────────────────────────────────────────────
step('Compilando el APK (la primera vez tarda 10–20 minutos)…');
// Ruta completa: cmd no siempre busca ejecutables en la carpeta actual.
const gradlew = join(ANDROID, isWindows ? 'gradlew.bat' : 'gradlew');
const build = spawnSync(`"${gradlew}" assembleRelease --console=plain`, { cwd: ANDROID, env, shell: true, stdio: 'inherit' });
if (build.status !== 0) fail('La compilación de Gradle falló. Revisa el primer "What went wrong" de arriba.');

// ── 5. Copia y verificación ──────────────────────────────────────────────────
const built = join(ANDROID, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!existsSync(built)) fail(`No se encontró el APK en ${built}`);
const version = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8')).expo.version;
const now = new Date();
const p2 = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}`; // hora local
const outDir = join(ROOT, 'apk');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, `EcoSur-Manager-${version}-${stamp}.apk`);
copyFileSync(built, out);

step('Verificando el APK…');
const buildTools = readdirSync(join(sdk, 'build-tools')).sort(byVersion)[0];
const bt = (tool) => join(sdk, 'build-tools', buildTools, isWindows ? `${tool}${tool === 'apksigner' ? '.bat' : '.exe'}` : tool);
const badging = execFileSync(bt('aapt2'), ['dump', 'badging', out], { encoding: 'utf8' });
const pkg = badging.match(/package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/);
const sdkMin = badging.match(/minSdkVersion:'(\d+)'/)?.[1];
const manifest = execFileSync(bt('aapt2'), ['dump', 'xmltree', '--file', 'AndroidManifest.xml', out], { encoding: 'utf8' });
const cleartext = /usesCleartextTraffic[^\n]*=(true|-1|0xffffffff)/i.test(manifest);
const signer = spawnSync(bt('apksigner'), ['verify', '--print-certs', out], { encoding: 'utf8', shell: isWindows, env });
if (signer.status !== 0) fail(`La firma del APK no es válida:\n${signer.stderr || signer.stdout}`);
// El tar de Windows (bsdtar) lee archivos zip como el APK; el de Git Bash no.
const tar = isWindows ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'unzip';
const zipList = execFileSync(tar, [isWindows ? '-tf' : '-l', out], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (!zipList.includes('assets/index.android.bundle')) fail('El APK no incluye el código de la app (index.android.bundle).');

console.log(`  Paquete:   ${pkg?.[1]} · versión ${pkg?.[3]} (código ${pkg?.[2]}) · Android ${sdkMin}+ (minSdk)`);
console.log(`  HTTP local permitido: ${cleartext ? 'sí' : 'NO'} · firma: válida (llave de depuración) · código de la app incluido`);
console.log(`\n✔ APK listo:\n  ${out}`);
console.log('  Instalación y conexión: docs/LOCAL_MODE.md → "Instalar el APK".');
