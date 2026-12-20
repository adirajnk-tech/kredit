import { Platform } from 'react-native';
import { isDemo } from '@/api';
import { confirmPhoneCode, firebaseConfigured, sendPhoneCode } from './firebase';

/**
 * How the app proves a phone number. The API accepts a Firebase ID token (production) or a
 * `dev:<phone>` token when the server allows development sign-in.
 *
 * - Demo mode, or no Firebase keys in the build: test sign-in (`dev`).
 * - Web with Firebase keys: SMS code in the page (`firebase`).
 * - Android and iPhone with Firebase keys: the whole sign-in happens on the website
 *   (see `app-handoff.ts`), so this provider is not used there.
 */
export interface PhoneAuthProvider {
  readonly name: 'dev' | 'firebase';
  /** Sends the OTP. Returns a hint to show, if any. */
  sendCode(phoneE164: string): Promise<{ hint?: string }>;
  /** Verifies the OTP and returns an ID token for POST /v1/auth/sign-in. */
  verify(phoneE164: string, code: string): Promise<string>;
}

export const devPhoneAuth: PhoneAuthProvider = {
  name: 'dev',
  async sendCode() {
    return { hint: 'Test mode: no SMS is sent. Enter any 6 digits.' };
  },
  async verify(phoneE164, code) {
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code');
    return `dev:${phoneE164}`;
  },
};

export const firebasePhoneAuth: PhoneAuthProvider = {
  name: 'firebase',
  async sendCode(phoneE164) {
    await sendPhoneCode(phoneE164);
    return {};
  },
  verify: (_phone, code) => confirmPhoneCode(code),
};

/** Which sign-in the app shows. */
export const signInMethod: 'dev' | 'web-firebase' | 'website-handoff' =
  isDemo || !firebaseConfigured
    ? 'dev'
    : Platform.OS === 'web'
      ? 'web-firebase'
      : 'website-handoff';

export const phoneAuth: PhoneAuthProvider =
  signInMethod === 'web-firebase' ? firebasePhoneAuth : devPhoneAuth;
