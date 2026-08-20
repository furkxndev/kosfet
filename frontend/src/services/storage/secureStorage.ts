import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AuthTokens } from '@/src/types/auth';

/**
 * Typed persistence layer for auth material.
 *
 * `expo-secure-store` is the primary backend on native. On web (and on any device
 * where the keychain module is unavailable) it transparently falls back to
 * `@react-native-async-storage/async-storage` so callers never have to branch.
 */

const TOKENS_KEY = 'kosfet.auth.tokens';
const KEYCHAIN_SERVICE = 'kosfet';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainService: KEYCHAIN_SERVICE,
};

const isWeb = Platform.OS === 'web';

/** `null` while undetermined, then cached for the lifetime of the JS context. */
let secureStoreAvailable: boolean | null = isWeb ? false : null;

async function canUseSecureStore(): Promise<boolean> {
  if (secureStoreAvailable !== null) return secureStoreAvailable;
  try {
    secureStoreAvailable = await SecureStore.isAvailableAsync();
  } catch {
    secureStoreAvailable = false;
  }
  return secureStoreAvailable;
}

/** SecureStore only accepts `[A-Za-z0-9._-]` keys; AsyncStorage accepts anything. */
function normalizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

/** Persist a raw string value. */
export async function setItem(key: string, value: string): Promise<void> {
  const storageKey = normalizeKey(key);
  if (await canUseSecureStore()) {
    try {
      await SecureStore.setItemAsync(storageKey, value, SECURE_OPTIONS);
      return;
    } catch {
      secureStoreAvailable = false;
    }
  }
  await AsyncStorage.setItem(storageKey, value);
}

/** Read a raw string value, or `null` when absent. */
export async function getItem(key: string): Promise<string | null> {
  const storageKey = normalizeKey(key);
  if (await canUseSecureStore()) {
    try {
      return await SecureStore.getItemAsync(storageKey, SECURE_OPTIONS);
    } catch {
      secureStoreAvailable = false;
    }
  }
  try {
    return await AsyncStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

/** Delete a stored value. Never throws. */
export async function removeItem(key: string): Promise<void> {
  const storageKey = normalizeKey(key);
  if (await canUseSecureStore()) {
    try {
      await SecureStore.deleteItemAsync(storageKey, SECURE_OPTIONS);
    } catch {
      secureStoreAvailable = false;
    }
  }
  try {
    await AsyncStorage.removeItem(storageKey);
  } catch {
    // A missing key is not an error worth surfacing.
  }
}

function isAuthTokens(value: unknown): value is AuthTokens {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AuthTokens>;
  return (
    typeof candidate.accessToken === 'string' &&
    candidate.accessToken.length > 0 &&
    typeof candidate.refreshToken === 'string' &&
    candidate.refreshToken.length > 0
  );
}

/** Persist the auth token pair. */
export async function saveTokens(t: AuthTokens): Promise<void> {
  const payload: AuthTokens = {
    accessToken: t.accessToken,
    refreshToken: t.refreshToken,
    expiresIn: typeof t.expiresIn === 'number' && Number.isFinite(t.expiresIn) ? t.expiresIn : 0,
  };
  await setItem(TOKENS_KEY, JSON.stringify(payload));
}

/** Read the persisted token pair, or `null` when missing/corrupt. */
export async function loadTokens(): Promise<AuthTokens | null> {
  const raw = await getItem(TOKENS_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isAuthTokens(parsed)) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresIn:
        typeof parsed.expiresIn === 'number' && Number.isFinite(parsed.expiresIn)
          ? parsed.expiresIn
          : 0,
    };
  } catch {
    return null;
  }
}

/** Forget the persisted token pair (logout / refresh failure). */
export async function clearTokens(): Promise<void> {
  await removeItem(TOKENS_KEY);
}

/** Alias of {@link saveTokens} (name used by `authStore`). */
export const setTokens = saveTokens;

/** Alias of {@link loadTokens} (name used by `authStore`). */
export const getTokens = loadTokens;

export const secureStorage = {
  saveTokens,
  loadTokens,
  clearTokens,
  setTokens,
  getTokens,
  setItem,
  getItem,
  removeItem,
};

export default secureStorage;
