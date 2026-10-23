import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

/**
 * Estado de sesión. Los tokens se guardan cifrados con SecureStore
 * (Keystore de Android / Keychain de iOS), nunca en AsyncStorage.
 */

const ACCESS_KEY = 'ecosur.accessToken';
const REFRESH_KEY = 'ecosur.refreshToken';
const USER_KEY = 'ecosur.user';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

interface SessionState {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: SessionUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  /** Mensaje para la pantalla de login (p. ej. "Tu sesión expiró"). */
  notice: string | null;
  restore: () => Promise<void>;
  signIn: (tokens: Tokens, user: SessionUser) => Promise<void>;
  setTokens: (tokens: Tokens) => Promise<void>;
  signOut: (notice?: string) => Promise<void>;
  clearNotice: () => void;
}

export const useSession = create<SessionState>((set) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,
  notice: null,

  restore: async () => {
    try {
      const [accessToken, refreshToken, userJson] = await Promise.all([
        SecureStore.getItemAsync(ACCESS_KEY),
        SecureStore.getItemAsync(REFRESH_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ]);
      if (refreshToken && userJson) {
        set({
          status: 'signedIn',
          accessToken,
          refreshToken,
          user: JSON.parse(userJson) as SessionUser,
        });
        return;
      }
    } catch {
      // Si el almacenamiento falla, se pide iniciar sesión de nuevo.
    }
    set({ status: 'signedOut' });
  },

  signIn: async (tokens, user) => {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken),
      SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
    ]);
    set({ status: 'signedIn', user, notice: null, ...tokens });
  },

  setTokens: async (tokens) => {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken),
      SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken),
    ]);
    set(tokens);
  },

  signOut: async (notice) => {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
    ]);
    set({
      status: 'signedOut',
      user: null,
      accessToken: null,
      refreshToken: null,
      notice: notice ?? null,
    });
  },

  clearNotice: () => set({ notice: null }),
}));
