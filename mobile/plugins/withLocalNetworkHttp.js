/**
 * Plugin de Expo: permite que la app instalada (APK) se conecte por http:// a la PC en la red local.
 *
 * Android bloquea el tráfico sin cifrar en las compilaciones de producción. El servidor local de
 * EcoSur Manager usa http://IP-de-la-PC:3000, así que el APK de uso local necesita esta excepción.
 * Android no permite limitarla a rangos de IP; por eso la app solo acepta http:// para direcciones
 * de red local (10.x, 172.16–31.x, 192.168.x, localhost, *.local; ver src/lib/server-url.ts) y exige
 * https:// para cualquier servidor en internet.
 *
 * Para una compilación de producción con servidor HTTPS, desactívala con ECOSUR_HTTPS_ONLY=1
 * (ya definido en el perfil "production" de eas.json).
 */
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withLocalNetworkHttp(config) {
  const httpsOnly = process.env.ECOSUR_HTTPS_ONLY === '1';
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
      if (httpsOnly) delete app.$['android:usesCleartextTraffic'];
      else app.$['android:usesCleartextTraffic'] = 'true';
    }
    return cfg;
  });
};
