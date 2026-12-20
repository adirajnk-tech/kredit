import type { Auth, ConfirmationResult } from 'firebase/auth';

/**
 * Firebase Authentication on the web (the PWA and the sign-in page the Android app opens).
 * Keys come from the EXPO_PUBLIC_FIREBASE_* build variables. A Firebase web API key is not a
 * secret: it only identifies the project. Abuse is limited by the authorised domains list in
 * the Firebase console and by reCAPTCHA.
 */
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every(
  (v) => typeof v === 'string' && v.length > 0,
);

/** The element reCAPTCHA attaches to; the sign-in screens render a View with this nativeID. */
export const RECAPTCHA_ELEMENT_ID = 'kredit-recaptcha';

let authPromise: Promise<Auth> | null = null;
function getFirebaseAuth(): Promise<Auth> {
  authPromise ??= (async () => {
    const { getApps, initializeApp } = await import('firebase/app');
    const { getAuth } = await import('firebase/auth');
    const app = getApps()[0] ?? initializeApp(config);
    const auth = getAuth(app);
    auth.useDeviceLanguage();
    return auth;
  })();
  return authPromise;
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That mobile number does not look right.',
  'auth/invalid-verification-code': 'That code is not right. Check the SMS and try again.',
  'auth/code-expired': 'That code has expired. Ask for a new one.',
  'auth/too-many-requests': 'Too many tries from this phone. Please wait a while and try again.',
  'auth/quota-exceeded':
    "Today's free SMS codes are used up. Sign in with Google, or try again tomorrow.",
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
  'auth/network-request-failed': 'No internet connection. Check your network and try again.',
  'auth/captcha-check-failed': 'The security check failed. Reload the page and try again.',
};

/** Turns a Firebase error into a sentence a first-time smartphone user can act on. */
export function firebaseMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  return MESSAGES[code] ?? 'Sign-in did not work. Please try again.';
}

let pending: ConfirmationResult | null = null;
let verifier: { clear(): void } | null = null;

/** Sends the SMS code. reCAPTCHA runs invisibly and only asks for a puzzle if it is unsure. */
export async function sendPhoneCode(phoneE164: string): Promise<void> {
  const auth = await getFirebaseAuth();
  const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth');
  verifier?.clear();
  const recaptcha = new RecaptchaVerifier(auth, RECAPTCHA_ELEMENT_ID, { size: 'invisible' });
  verifier = recaptcha;
  try {
    pending = await signInWithPhoneNumber(auth, phoneE164, recaptcha);
  } catch (e) {
    recaptcha.clear();
    verifier = null;
    throw new Error(firebaseMessage(e));
  }
}

/** Checks the SMS code and returns a Firebase ID token for KREDIT. */
export async function confirmPhoneCode(code: string): Promise<string> {
  if (!pending) throw new Error('Ask for a code first.');
  try {
    const result = await pending.confirm(code);
    return await finish(result.user);
  } catch (e) {
    throw new Error(firebaseMessage(e));
  }
}

/** Google sign-in in a pop-up (customers and hosts, so SMS codes are kept for workers). */
export async function googleIdToken(): Promise<string> {
  const auth = await getFirebaseAuth();
  const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    return await finish(result.user);
  } catch (e) {
    throw new Error(firebaseMessage(e));
  }
}

/** KREDIT keeps its own session, so the Firebase one is closed straight after. */
async function finish(user: { getIdToken(): Promise<string> }): Promise<string> {
  const token = await user.getIdToken();
  const auth = await getFirebaseAuth();
  const { signOut } = await import('firebase/auth');
  await signOut(auth).catch(() => undefined);
  pending = null;
  verifier?.clear();
  verifier = null;
  return token;
}
