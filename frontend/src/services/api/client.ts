import axios, { AxiosHeaders } from 'axios';
import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

import { API_BASE_URL } from '@/src/constants/config';
import type { ApiError } from '@/src/types/api';
import type { AuthTokens } from '@/src/types/auth';

/** Path (relative to the API base URL) of the token refresh endpoint. */
const REFRESH_PATH = '/auth/refresh';

const REQUEST_TIMEOUT_MS = 15000;

/** Turkish fallbacks for transport-level failures with no server envelope. */
const MESSAGE_OFFLINE = 'İnternet bağlantısı yok.';
const MESSAGE_UNREACHABLE = 'Sunucuya ulaşılamadı.';
const MESSAGE_UNKNOWN = 'Beklenmeyen bir hata oluştu.';

/**
 * Session callbacks supplied by the auth store. Keeping them behind this
 * indirection is what stops `client.ts` from importing the store (which would
 * create a module cycle: store → api → store).
 */
export interface ApiSessionHandlers {
  getTokens: () => AuthTokens | null;
  setTokens: (t: AuthTokens) => void | Promise<void>;
  onAuthFailure: () => void | Promise<void>;
}

let sessionHandlers: ApiSessionHandlers | null = null;

/** Register the auth-store callbacks used by the interceptors. */
export function configureApiSession(handlers: ApiSessionHandlers): void {
  sessionHandlers = handlers;
}

/** Drop the registered handlers and any in-flight refresh (used on hard logout). */
export function resetApiSession(): void {
  sessionHandlers = null;
  refreshPromise = null;
}

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Bare client used for the refresh call itself — it deliberately carries no
 * interceptors so a failing refresh can never recurse.
 */
const refreshClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

function isRefreshCall(config: { url?: string } | undefined): boolean {
  const url = config?.url ?? '';
  return url.includes(REFRESH_PATH);
}

function withAuthHeader(config: InternalAxiosRequestConfig, accessToken: string): void {
  const headers = AxiosHeaders.from(config.headers ?? {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  config.headers = headers;
}

api.interceptors.request.use((config) => {
  if (isRefreshCall(config)) return config;
  const tokens = sessionHandlers?.getTokens() ?? null;
  if (tokens?.accessToken) {
    withAuthHeader(config, tokens.accessToken);
  }
  return config;
});

/** Single-flight guard: every concurrent 401 awaits the same refresh promise. */
let refreshPromise: Promise<AuthTokens> | null = null;

async function performRefresh(refreshToken: string): Promise<AuthTokens> {
  const response = await refreshClient.post<Partial<AuthTokens>>(REFRESH_PATH, { refreshToken });
  const data = response.data;
  if (
    !data ||
    typeof data.accessToken !== 'string' ||
    data.accessToken.length === 0 ||
    typeof data.refreshToken !== 'string' ||
    data.refreshToken.length === 0
  ) {
    throw new Error('Oturum yenilenemedi.');
  }
  const tokens: AuthTokens = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresIn: typeof data.expiresIn === 'number' && Number.isFinite(data.expiresIn) ? data.expiresIn : 0,
  };
  await sessionHandlers?.setTokens(tokens);
  return tokens;
}

function refreshTokensOnce(refreshToken: string): Promise<AuthTokens> {
  if (!refreshPromise) {
    refreshPromise = performRefresh(refreshToken).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const status = error.response?.status;

    if (status !== 401 || !config || config._retry === true || isRefreshCall(config)) {
      return Promise.reject(error);
    }

    const handlers = sessionHandlers;
    const currentRefreshToken = handlers?.getTokens()?.refreshToken;

    if (!handlers || !currentRefreshToken) {
      await handlers?.onAuthFailure();
      return Promise.reject(error);
    }

    config._retry = true;

    try {
      const tokens = await refreshTokensOnce(currentRefreshToken);
      withAuthHeader(config, tokens.accessToken);
      return await api.request(config);
    } catch {
      await handlers.onAuthFailure();
      return Promise.reject(error);
    }
  },
);

function errorNameForStatus(status: number): string {
  if (status >= 500) return 'Internal Server Error';
  if (status === 404) return 'Not Found';
  if (status === 409) return 'Conflict';
  if (status === 403) return 'Forbidden';
  if (status === 401) return 'Unauthorized';
  if (status >= 400) return 'Bad Request';
  return 'Error';
}

function isMessageShape(value: unknown): value is string | string[] {
  return typeof value === 'string' || (Array.isArray(value) && value.every((v) => typeof v === 'string'));
}

/**
 * Normalise anything thrown by axios into the backend's error envelope so the UI
 * has one shape to render, with Turkish fallbacks for offline/timeout cases.
 */
export function extractApiError(e: unknown): ApiError {
  if (axios.isAxiosError(e)) {
    const status = e.response?.status ?? 0;
    const body: unknown = e.response?.data;

    if (body !== null && typeof body === 'object') {
      const envelope = body as Partial<ApiError>;
      if (isMessageShape(envelope.message)) {
        return {
          statusCode: typeof envelope.statusCode === 'number' ? envelope.statusCode : status,
          message: envelope.message,
          error: typeof envelope.error === 'string' ? envelope.error : errorNameForStatus(status),
          path: typeof envelope.path === 'string' ? envelope.path : undefined,
          timestamp: typeof envelope.timestamp === 'string' ? envelope.timestamp : undefined,
          requestId: typeof envelope.requestId === 'string' ? envelope.requestId : undefined,
        };
      }
    }

    if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') {
      return { statusCode: 0, message: MESSAGE_UNREACHABLE, error: 'Timeout' };
    }

    if (!e.response) {
      return {
        statusCode: 0,
        message: e.code === 'ERR_NETWORK' ? MESSAGE_OFFLINE : MESSAGE_UNREACHABLE,
        error: 'NetworkError',
      };
    }

    if (typeof body === 'string' && body.trim().length > 0) {
      return { statusCode: status, message: body, error: errorNameForStatus(status) };
    }

    return { statusCode: status, message: e.message || MESSAGE_UNKNOWN, error: errorNameForStatus(status) };
  }

  if (e instanceof Error) {
    return { statusCode: 0, message: e.message || MESSAGE_UNKNOWN, error: e.name || 'Error' };
  }

  return { statusCode: 0, message: MESSAGE_UNKNOWN, error: 'UnknownError' };
}

/** First human-readable line of an API error — handy for toasts and inline hints. */
export function apiErrorMessage(e: unknown): string {
  const { message } = extractApiError(e);
  if (Array.isArray(message)) return message[0] ?? MESSAGE_UNKNOWN;
  return message.length > 0 ? message : MESSAGE_UNKNOWN;
}

export default api;
