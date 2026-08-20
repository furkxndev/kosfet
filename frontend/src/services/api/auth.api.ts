import { api } from '@/src/services/api/client';
import type { AuthTokens, Credentials, RegisterPayload } from '@/src/types/auth';
import type { UserProfile } from '@/src/types/user';

/** POST /auth/{register,login,refresh} all answer with tokens + the profile. */
export type AuthResponse = AuthTokens & { user: UserProfile };

/** POST /auth/login */
export function login(c: Credentials): Promise<AuthResponse> {
  return api.post<AuthResponse>('/auth/login', c).then((r) => r.data);
}

/** POST /auth/register */
export function register(p: RegisterPayload): Promise<AuthResponse> {
  return api.post<AuthResponse>('/auth/register', p).then((r) => r.data);
}

/** POST /auth/refresh */
export function refreshTokens(refreshToken: string): Promise<AuthResponse> {
  return api.post<AuthResponse>('/auth/refresh', { refreshToken }).then((r) => r.data);
}

/** POST /auth/logout */
export function logout(refreshToken: string): Promise<void> {
  return api.post('/auth/logout', { refreshToken }).then(() => undefined);
}

/** GET /auth/me */
export function fetchMe(): Promise<UserProfile> {
  return api.get<UserProfile>('/auth/me').then((r) => r.data);
}

export const authApi = { login, register, refreshTokens, logout, fetchMe };

export default authApi;
