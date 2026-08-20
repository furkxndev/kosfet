import { create } from 'zustand';

import * as authApi from '@/src/services/api/auth.api';
import { configureApiSession, extractApiError } from '@/src/services/api/client';
import * as secureStorage from '@/src/services/storage/secureStorage';
import type { AuthTokens, Credentials, RegisterPayload } from '@/src/types/auth';
import type { UserProfile } from '@/src/types/user';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthState {
  status: AuthStatus;
  tokens: AuthTokens | null;
  user: UserProfile | null;
  error: string | null;

  /** Restore the session from secure storage; degrades to `anonymous` on any failure. */
  bootstrap: () => Promise<void>;
  login: (credentials: Credentials) => Promise<UserProfile>;
  register: (payload: RegisterPayload) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  setTokens: (tokens: AuthTokens | null) => Promise<void>;
  clearError: () => void;
}

/** Turn an unknown thrown value into a Turkish, user-presentable sentence. */
export function describeAuthError(error: unknown, fallback: string): string {
  const api = extractApiError(error);
  const raw = Array.isArray(api.message) ? api.message[0] : api.message;
  const message = typeof raw === 'string' ? raw.trim() : '';

  switch (api.statusCode) {
    case 0:
      return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
    case 400:
      return message.length > 0 ? message : 'Girdiğiniz bilgiler geçersiz.';
    case 401:
      return 'E-posta veya şifre hatalı.';
    case 403:
      return 'Bu işlem için yetkiniz yok.';
    case 404:
      return message.length > 0 ? message : 'Kayıt bulunamadı.';
    case 409:
      return message.length > 0 ? message : 'Bu e-posta veya kullanıcı adı zaten kullanılıyor.';
    case 429:
      return 'Çok fazla deneme yaptınız. Lütfen biraz bekleyin.';
    default:
      if (api.statusCode >= 500) return 'Sunucu hatası. Lütfen daha sonra tekrar deneyin.';
      return message.length > 0 ? message : fallback;
  }
}

async function persistTokens(tokens: AuthTokens | null): Promise<void> {
  try {
    if (tokens) {
      await secureStorage.setTokens(tokens);
    } else {
      await secureStorage.clearTokens();
    }
  } catch {
    // Storage failures must never break the session in memory.
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  tokens: null,
  user: null,
  error: null,

  bootstrap: async () => {
    set({ status: 'loading', error: null });
    try {
      const stored = await secureStorage.getTokens();
      if (!stored || !stored.accessToken) {
        set({ status: 'anonymous', tokens: null, user: null });
        return;
      }
      set({ tokens: stored });
      const user = await authApi.fetchMe();
      set({ status: 'authenticated', user, tokens: get().tokens, error: null });
    } catch {
      await persistTokens(null);
      set({ status: 'anonymous', tokens: null, user: null, error: null });
    }
  },

  login: async (credentials: Credentials) => {
    set({ error: null });
    try {
      const result = await authApi.login(credentials);
      const tokens: AuthTokens = {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresIn: result.expiresIn,
      };
      await persistTokens(tokens);
      set({ status: 'authenticated', tokens, user: result.user, error: null });
      return result.user;
    } catch (error) {
      const message = describeAuthError(error, 'Giriş yapılamadı.');
      set({ error: message });
      throw new Error(message);
    }
  },

  register: async (payload: RegisterPayload) => {
    set({ error: null });
    try {
      const result = await authApi.register(payload);
      const tokens: AuthTokens = {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresIn: result.expiresIn,
      };
      await persistTokens(tokens);
      set({ status: 'authenticated', tokens, user: result.user, error: null });
      return result.user;
    } catch (error) {
      const message = describeAuthError(error, 'Kayıt oluşturulamadı.');
      set({ error: message });
      throw new Error(message);
    }
  },

  logout: async () => {
    const refreshToken = get().tokens?.refreshToken;
    // Optimistically drop the session so no further request is authenticated.
    set({ status: 'anonymous', tokens: null, user: null, error: null });
    await persistTokens(null);
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Best-effort server-side revocation.
      }
    }
  },

  setUser: (user: UserProfile | null) => {
    set({ user });
  },

  setTokens: async (tokens: AuthTokens | null) => {
    set(tokens ? { tokens } : { tokens: null, user: null, status: 'anonymous' });
    await persistTokens(tokens);
  },

  clearError: () => {
    set({ error: null });
  },
}));

/**
 * Module-level wiring: the axios layer reads/writes the session through the store,
 * and a terminal refresh failure logs the user out.
 */
configureApiSession({
  getTokens: () => useAuthStore.getState().tokens,
  setTokens: (tokens: AuthTokens) => useAuthStore.getState().setTokens(tokens),
  onAuthFailure: () => useAuthStore.getState().logout(),
});

export default useAuthStore;
