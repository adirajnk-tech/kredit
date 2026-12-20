import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Where the refresh token lives: the OS keychain on phones, localStorage on the web. */
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'kredit.refreshToken';

export const tokenStore: TokenStore =
  Platform.OS === 'web'
    ? {
        get: async () => globalThis.localStorage?.getItem(KEY) ?? null,
        set: async (token) => globalThis.localStorage?.setItem(KEY, token),
        clear: async () => globalThis.localStorage?.removeItem(KEY),
      }
    : {
        get: () => SecureStore.getItemAsync(KEY),
        set: (token) => SecureStore.setItemAsync(KEY, token),
        clear: () => SecureStore.deleteItemAsync(KEY),
      };
