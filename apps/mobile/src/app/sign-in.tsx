import { router } from 'expo-router';
import { useState } from 'react';
import { errorMessage } from '@/api';
import { signInMethod } from '@/auth/provider';
import { SignInForm } from '@/auth/SignInForm';
import { Button, ErrorBanner, Screen, Stack, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { useSession } from '@/state/session';

export default function SignIn() {
  const { signInWithIdToken, signInViaWebsite } = useSession();
  const [error, setError] = useState<string | null>(null);
  const go = ({ isNewUser }: { isNewUser: boolean }) =>
    router.replace(isNewUser ? '/onboarding' : '/home');

  if (signInMethod === 'website-handoff') {
    const start = async () => {
      setError(null);
      try {
        go(await signInViaWebsite());
      } catch (e) {
        setError(e instanceof Error && !('status' in e) ? e.message : errorMessage(e));
      }
    };
    return (
      <Screen>
        <Stack gap={space.lg}>
          <Text variant="title">Sign in</Text>
          <Text tone="soft">
            A secure KREDIT page opens in your browser. Enter your mobile number and the SMS code
            there (or use Google if you are hiring), and you come straight back here.
          </Text>
          {error ? <ErrorBanner message={error} /> : null}
          <Button title="Sign in with mobile number" onPress={start} />
          <Text variant="small" tone="muted">
            By continuing you agree to the Terms and Privacy Policy. You must be 18 or older.
          </Text>
        </Stack>
      </Screen>
    );
  }

  return (
    <Screen>
      <SignInForm onToken={async (idToken) => go(await signInWithIdToken(idToken))} />
    </Screen>
  );
}
