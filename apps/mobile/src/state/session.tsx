import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { api, isDemo, type MeResponse } from '@/api';
import { tokenStore } from '@/api/token-store';
import { signInThroughWebsite } from '@/auth/app-handoff';
import { phoneAuth } from '@/auth/provider';
import { deviceFingerprint, platform } from '@/lib/device';

export type AppMode = 'hire' | 'work';

interface SessionValue {
  status: 'loading' | 'signedOut' | 'signedIn';
  me: MeResponse | null;
  mode: AppMode;
  setMode(mode: AppMode): void;
  /** Exchanges a verified phone for a KREDIT session. */
  signInWithPhone(phoneE164: string, code: string): Promise<{ isNewUser: boolean }>;
  /** Google on the web: exchanges a Firebase ID token for a KREDIT session. */
  signInWithIdToken(idToken: string): Promise<{ isNewUser: boolean }>;
  /** Android and iPhone: signs in on KREDIT's website and comes back with a one-time code. */
  signInViaWebsite(): Promise<{ isNewUser: boolean }>;
  signOut(): Promise<void>;
  refreshMe(): Promise<MeResponse | null>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionValue['status']>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [mode, setMode] = useState<AppMode>('hire');

  const refreshMe = useCallback(async () => {
    try {
      const value = await api.getMe();
      setMe(value);
      setStatus('signedIn');
      return value;
    } catch {
      setMe(null);
      setStatus('signedOut');
      return null;
    }
  }, []);

  // Restore a previous session on launch.
  useEffect(() => {
    (async () => {
      const token = await tokenStore.get();
      if (!token) return setStatus('signedOut');
      if (isDemo) {
        await api.signIn('dev:demo', { fingerprint: deviceFingerprint(), platform });
        const name = globalThis.localStorage?.getItem('kredit.demoName');
        if (name) await api.updateMe({ displayName: name, birthYear: 1995, confirmAdult: true });
      }
      const value = await refreshMe();
      if (value?.worker && !value.user.roles.includes('customer')) setMode('work');
    })();
  }, [refreshMe]);

  const finishSignIn = useCallback(
    async (session: { isNewUser: boolean; user: { displayName: string | null } }) => {
      if (isDemo) await tokenStore.set('demo');
      await refreshMe();
      return { isNewUser: session.isNewUser || !session.user.displayName };
    },
    [refreshMe],
  );

  const signInWithIdToken = useCallback(
    async (idToken: string) =>
      finishSignIn(await api.signIn(idToken, { fingerprint: deviceFingerprint(), platform })),
    [finishSignIn],
  );

  const signInWithPhone = useCallback(
    async (phoneE164: string, code: string) =>
      signInWithIdToken(await phoneAuth.verify(phoneE164, code)),
    [signInWithIdToken],
  );

  const signInViaWebsite = useCallback(async () => {
    const { code, verifier } = await signInThroughWebsite();
    return finishSignIn(
      await api.redeemHandoff(code, verifier, { fingerprint: deviceFingerprint(), platform }),
    );
  }, [finishSignIn]);

  const signOut = useCallback(async () => {
    await api.signOut();
    await tokenStore.clear();
    globalThis.localStorage?.removeItem('kredit.demoName');
    setMe(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({
      status,
      me,
      mode,
      setMode,
      signInWithPhone,
      signInWithIdToken,
      signInViaWebsite,
      signOut,
      refreshMe,
    }),
    [status, me, mode, signInWithPhone, signInWithIdToken, signInViaWebsite, signOut, refreshMe],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}

const SIGNED_OUT: MeResponse = {
  user: {
    id: '',
    phone: null,
    email: null,
    displayName: null,
    photoUrl: null,
    language: 'en',
    area: null,
    home: null,
    roles: [],
    status: 'active',
    createdAt: new Date(0).toISOString(),
  },
  worker: null,
  consents: [],
};

/** The signed-in user. Screens sit behind the sign-in gate; during sign-out an empty user is returned. */
export function useMe(): MeResponse {
  return useSession().me ?? SIGNED_OUT;
}
