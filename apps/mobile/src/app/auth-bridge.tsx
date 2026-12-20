import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage } from '@/api';
import { SignInForm } from '@/auth/SignInForm';
import { Button, Card, ErrorBanner, Screen, Stack, Text } from '@/design/components';
import { space } from '@/design/tokens';

/** Only the KREDIT app may receive the one-time code (no open redirect to other sites). */
const APP_REDIRECT = /^kredit:\/\/[A-Za-z0-9/_-]*$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Website page the Android app opens to sign in. It runs phone or Google sign-in in the
 * browser, asks the API for a one-time code bound to the app's PKCE challenge, and sends the
 * browser back to the app with that code.
 */
export default function AuthBridge() {
  const { challenge, redirect } = useLocalSearchParams<{ challenge?: string; redirect?: string }>();
  const [back, setBack] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const valid =
    !!challenge && CHALLENGE.test(challenge) && !!redirect && APP_REDIRECT.test(redirect);

  if (!valid) {
    return (
      <Screen>
        <ErrorBanner message="This sign-in link is not complete. Go back to the KREDIT app and tap Sign in again." />
      </Screen>
    );
  }

  if (back) {
    return (
      <Screen>
        <Card>
          <Stack gap={space.md}>
            <Text variant="title">You are signed in</Text>
            <Text tone="soft">Going back to the KREDIT app…</Text>
            <Button title="Open the KREDIT app" onPress={() => window.location.assign(back)} />
          </Stack>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {error ? <ErrorBanner message={error} /> : null}
      <SignInForm
        onToken={async (idToken) => {
          try {
            const { code } = await api.startHandoff(idToken, challenge);
            const url = `${redirect}${redirect.includes('?') ? '&' : '?'}code=${encodeURIComponent(code)}`;
            setBack(url);
            window.location.assign(url);
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      />
    </Screen>
  );
}
