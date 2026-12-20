import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { bytesToBase64Url, toBase64Url } from './pkce';

/**
 * Android and iPhone sign in through KREDIT's website, which runs Firebase phone and Google
 * sign-in in a real browser. The app sends a PKCE challenge and gets back a one-time code that
 * only it can redeem (RFC 7636), so no login token ever travels in a link.
 */
export const WEB_APP_URL = (
  process.env.EXPO_PUBLIC_WEB_APP_URL || 'https://adirajnk-tech.github.io/kredit/app'
).replace(/\/$/, '');

export async function signInThroughWebsite(): Promise<{ code: string; verifier: string }> {
  const verifier = bytesToBase64Url(Crypto.getRandomBytes(32));
  const challenge = toBase64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    }),
  );
  const redirect = Linking.createURL('auth');
  const url = `${WEB_APP_URL}/auth-bridge?challenge=${challenge}&redirect=${encodeURIComponent(redirect)}`;
  const result = await WebBrowser.openAuthSessionAsync(url, redirect);
  if (result.type !== 'success') throw new Error('Sign-in was closed before it finished.');
  const code = Linking.parse(result.url).queryParams?.code;
  if (typeof code !== 'string' || !code)
    throw new Error('Sign-in did not finish. Please try again.');
  return { code, verifier };
}
