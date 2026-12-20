import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { Loading } from '@/design/components';
import { useSession } from '@/state/session';

/** Sends people to the right place: welcome, finish sign-up, or the app. */
export default function Index() {
  const { status, me } = useSession();
  if (status === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Loading label="Starting KREDIT" />
      </View>
    );
  }
  if (status === 'signedOut' || !me) return <Redirect href="/welcome" />;
  if (!me.user.displayName) return <Redirect href="/onboarding" />;
  return <Redirect href="/home" />;
}
