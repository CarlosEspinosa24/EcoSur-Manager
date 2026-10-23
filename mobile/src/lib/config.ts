/**
 * URL base de la API. Se define en mobile/.env (EXPO_PUBLIC_API_URL).
 * Las variables EXPO_PUBLIC_* se incrustan en la app: NUNCA pongas secretos aquí.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

if (!API_URL) {
  console.warn('EXPO_PUBLIC_API_URL no está definida. Crea mobile/.env a partir de .env.example');
}
