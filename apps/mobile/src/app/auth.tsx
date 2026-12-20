import { router } from 'expo-router';
import { useEffect } from 'react';
import { Button, Loading, Screen } from '@/design/components';

/**
 * The website sends the browser back to kredit://auth?code=… . The sign-in screen that opened
 * the browser picks the code up; this route only shows a spinner while it does, and lets the
 * person continue if the app was restarted in between.
 */
export default function AuthReturn() {
  useEffect(() => {
    const timer = setTimeout(() => router.replace('/'), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Screen>
      <Loading label="Signing you in" />
      <Button title="Continue" variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}
