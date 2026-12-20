/**
 * How the app proves a phone number. The API accepts a Firebase ID token (production) or a
 * `dev:<phone>` token when the server allows development sign-in. Firebase phone OTP is a
 * plug-in-later step (see apps/mobile/README.md): add the keys and swap this provider.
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

export const phoneAuth: PhoneAuthProvider = devPhoneAuth;
