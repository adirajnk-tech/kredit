import { router } from 'expo-router';
import { Button, EmptyState, Screen } from '@/design/components';

export default function NotFound() {
  return (
    <Screen>
      <EmptyState
        icon="🧭"
        title="Page not found"
        body="This link may be old or mistyped."
        action={<Button title="Go home" onPress={() => router.replace('/')} />}
      />
    </Screen>
  );
}
