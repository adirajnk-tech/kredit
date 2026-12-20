import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import type { Language } from '@/api';

/** Voices for each app language. Konkani has no common voice yet, so Marathi's is used. */
const VOICE_LANG: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  kok: 'mr-IN',
};

/** Reads text aloud with the phone's own voice (free, works offline on most phones). */
export function speak(text: string, language: Language = 'en') {
  Speech.stop();
  Speech.speak(text, { language: VOICE_LANG[language], rate: 0.95 });
}

export function stopSpeaking() {
  void Speech.stop();
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function recognitionCtor(): (new () => Recognition) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * True where the app can listen by itself (Chrome and Edge on the web). On the Android app,
 * people tap the microphone on their keyboard instead, which every phone already has.
 */
export const canListen = () => recognitionCtor() !== null;

/** Listens once and resolves with what was heard (empty string if nothing). */
export function listenOnce(language: Language = 'en'): Promise<string> {
  const Ctor = recognitionCtor();
  if (!Ctor) return Promise.resolve('');
  return new Promise((resolve, reject) => {
    const r = new Ctor();
    r.lang = VOICE_LANG[language];
    r.interimResults = false;
    r.maxAlternatives = 1;
    let heard = '';
    r.onresult = (e) => {
      heard = e.results[0]?.[0]?.transcript ?? '';
    };
    r.onerror = (e) =>
      e.error === 'no-speech' ? resolve('') : reject(new Error(`Microphone: ${e.error}`));
    r.onend = () => resolve(heard);
    r.start();
  });
}
