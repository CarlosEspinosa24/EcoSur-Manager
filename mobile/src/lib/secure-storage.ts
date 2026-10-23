import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Almacenamiento de credenciales.
 * - Teléfono: SecureStore (cifrado con Keystore de Android / Keychain de iOS).
 * - Navegador (solo para pruebas de desarrollo): localStorage, que NO está cifrado.
 *   La versión web no es un objetivo de producción.
 */
const isWeb = Platform.OS === 'web';

export const secureStorage = {
  get: (key: string): Promise<string | null> =>
    isWeb ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key),
  set: (key: string, value: string): Promise<void> => {
    if (isWeb) {
      globalThis.localStorage?.setItem(key, value);
      return Promise.resolve();
    }
    return SecureStore.setItemAsync(key, value);
  },
  remove: (key: string): Promise<void> => {
    if (isWeb) {
      globalThis.localStorage?.removeItem(key);
      return Promise.resolve();
    }
    return SecureStore.deleteItemAsync(key);
  },
};
