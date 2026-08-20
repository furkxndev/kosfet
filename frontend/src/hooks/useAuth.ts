import { useCallback, useState } from 'react';

import { describeAuthError, useAuthStore } from '@/src/store/authStore';
import type { AuthStatus } from '@/src/store/authStore';
import type { AuthTokens, Credentials, RegisterPayload } from '@/src/types/auth';
import type { UserProfile } from '@/src/types/user';

/** Re-exported so other hooks share one Turkish error vocabulary. */
export { describeAuthError as describeApiError };

export interface UseAuthResult {
  status: AuthStatus;
  user: UserProfile | null;
  tokens: AuthTokens | null;
  error: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  bootstrap: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  clearError: () => void;
}

/** Whole-session view of the auth store. */
export function useAuth(): UseAuthResult {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const tokens = useAuthStore((s) => s.tokens);
  const error = useAuthStore((s) => s.error);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const logout = useAuthStore((s) => s.logout);
  const setUser = useAuthStore((s) => s.setUser);
  const clearError = useAuthStore((s) => s.clearError);

  return {
    status,
    user,
    tokens,
    error,
    isLoading: status === 'loading',
    isAuthenticated: status === 'authenticated',
    bootstrap,
    logout,
    setUser,
    clearError,
  };
}

export function useCurrentUser(): UserProfile | null {
  return useAuthStore((s) => s.user);
}

export function useIsAuthenticated(): boolean {
  return useAuthStore((s) => s.status === 'authenticated');
}

export function useAuthStatus(): AuthStatus {
  return useAuthStore((s) => s.status);
}

export interface MutationState {
  isPending: boolean;
  error: string | null;
  reset: () => void;
}

export interface UseLoginMutationResult extends MutationState {
  login: (credentials: Credentials) => Promise<UserProfile | null>;
}

export function useLoginMutation(): UseLoginMutationResult {
  const loginAction = useAuthStore((s) => s.login);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => setError(null), []);

  const login = useCallback(
    async (credentials: Credentials): Promise<UserProfile | null> => {
      setIsPending(true);
      setError(null);
      try {
        return await loginAction(credentials);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Giriş yapılamadı.');
        return null;
      } finally {
        setIsPending(false);
      }
    },
    [loginAction],
  );

  return { login, isPending, error, reset };
}

export interface UseRegisterMutationResult extends MutationState {
  register: (payload: RegisterPayload) => Promise<UserProfile | null>;
}

export function useRegisterMutation(): UseRegisterMutationResult {
  const registerAction = useAuthStore((s) => s.register);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => setError(null), []);

  const register = useCallback(
    async (payload: RegisterPayload): Promise<UserProfile | null> => {
      setIsPending(true);
      setError(null);
      try {
        return await registerAction(payload);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.');
        return null;
      } finally {
        setIsPending(false);
      }
    },
    [registerAction],
  );

  return { register, isPending, error, reset };
}

export interface UseLogoutMutationResult extends MutationState {
  logout: () => Promise<void>;
}

export function useLogoutMutation(): UseLogoutMutationResult {
  const logoutAction = useAuthStore((s) => s.logout);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => setError(null), []);

  const logout = useCallback(async (): Promise<void> => {
    setIsPending(true);
    setError(null);
    try {
      await logoutAction();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Çıkış yapılamadı.');
    } finally {
      setIsPending(false);
    }
  }, [logoutAction]);

  return { logout, isPending, error, reset };
}
