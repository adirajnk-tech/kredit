import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';
import { color } from '@/design/tokens';
import { useSession } from '@/state/session';

const icon =
  (glyph: string) =>
  ({ focused }: { focused: boolean }) => (
    <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.55 }}>{glyph}</Text>
  );

export default function TabsLayout() {
  const { status, me } = useSession();
  if (status === 'signedOut') return <Redirect href="/welcome" />;
  if (status === 'signedIn' && me && !me.user.displayName) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: color.paper },
        headerShadowVisible: false,
        headerTitleStyle: { color: color.ink, fontWeight: '700' },
        tabBarActiveTintColor: color.brand,
        tabBarInactiveTintColor: color.inkMuted,
        tabBarStyle: {
          backgroundColor: color.card,
          borderTopColor: color.line,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        sceneStyle: { backgroundColor: color.paper },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ title: 'Home', headerShown: false, tabBarIcon: icon('🏠') }}
      />
      <Tabs.Screen name="jobs" options={{ title: 'Jobs', tabBarIcon: icon('🧾') }} />
      <Tabs.Screen name="karma" options={{ title: 'Karma', tabBarIcon: icon('✨') }} />
      <Tabs.Screen name="community" options={{ title: 'Community', tabBarIcon: icon('🤝') }} />
      <Tabs.Screen name="events" options={{ title: 'Events', href: null }} />
      <Tabs.Screen name="me" options={{ title: 'Me', tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
