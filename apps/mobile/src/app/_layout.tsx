import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DemoBanner } from '@/components/DemoBanner';
import { color, font } from '@/design/tokens';
import { SessionProvider, useSession } from '@/state/session';
import { ToastProvider } from '@/state/toast';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Shell() {
  const { status } = useSession();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <View style={{ paddingTop: insets.top, backgroundColor: color.marigold }}>
        <DemoBanner />
      </View>
      <Stack
        screenOptions={
          {
            headerStyle: { backgroundColor: color.paper },
            headerShadowVisible: false,
            headerTintColor: color.brand,
            headerTitleStyle: { ...font.heading, color: color.ink },
            headerBackTitle: 'Back',
            contentStyle: { backgroundColor: color.paper },
            headerTopInsetEnabled: false,
          } as object
        }
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
        <Stack.Screen name="auth-bridge" options={{ title: 'Sign in to KREDIT' }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ title: 'About you', headerBackVisible: false }}
        />
        <Stack.Screen name="worker-setup" options={{ title: 'Your work profile' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="task/new" options={{ title: 'Post a job' }} />
        <Stack.Screen name="task/[id]" options={{ title: 'Job' }} />
        <Stack.Screen name="task/chat" options={{ title: 'Chat' }} />
        <Stack.Screen name="worker/[id]" options={{ title: 'Karma card' }} />
        <Stack.Screen name="passport" options={{ title: 'Work Passport' }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Event' }} />
        <Stack.Screen name="event/new" options={{ title: 'New event' }} />
        <Stack.Screen name="verification" options={{ title: 'Get verified' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy and data' }} />
        <Stack.Screen name="support/index" options={{ title: 'Help and requests' }} />
        <Stack.Screen name="support/[id]" options={{ title: 'Request' }} />
        <Stack.Screen name="rides/index" options={{ title: 'Shared rides' }} />
        <Stack.Screen name="rides/new" options={{ title: 'Offer a ride' }} />
        <Stack.Screen name="rides/[id]" options={{ title: 'Ride' }} />
        <Stack.Screen name="skills/index" options={{ title: 'Skills' }} />
        <Stack.Screen name="skills/new" options={{ title: 'Teach a skill' }} />
        <Stack.Screen name="places/index" options={{ title: 'Rate places' }} />
        <Stack.Screen name="places/[id]" options={{ title: 'Place' }} />
        <Stack.Screen name="voice" options={{ title: 'Ask KREDIT' }} />
      </Stack>
      <StatusBar style="dark" />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
