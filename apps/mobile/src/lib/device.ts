import { Platform } from 'react-native';

const KEY = 'kredit.deviceId';

/** A random id for this install, used by the server only as a hashed fraud signal. */
export function deviceFingerprint(): string {
  const make = () =>
    `${Platform.OS}-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  if (Platform.OS === 'web') {
    const store = globalThis.localStorage;
    const existing = store?.getItem(KEY);
    if (existing) return existing;
    const id = make();
    store?.setItem(KEY, id);
    return id;
  }
  return make();
}

export const platform = (
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web'
) as 'android' | 'ios' | 'web';
