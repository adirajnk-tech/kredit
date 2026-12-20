import { router } from 'expo-router';
import { View } from 'react-native';
import { api } from '@/api';
import { Badge, Card, Row, Screen, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { useAsync } from '@/state/use-async';

const SECTIONS = [
  {
    href: '/rides',
    icon: '🚗',
    title: 'Share a ride',
    body: 'Going the same way? Split the fuel by UPI, or ride free and the driver earns Karma.',
  },
  {
    href: '/skills',
    icon: '🎓',
    title: 'Learn and teach skills',
    body: 'Teach what you know, or learn something new, for money or for Karma.',
  },
  {
    href: '/places',
    icon: '🏨',
    title: 'Rate places',
    body: 'Hotels, homestays and villas, rated by guests and by the people who work there.',
  },
  {
    href: '/events',
    icon: '🌱',
    title: 'Community events',
    body: 'Beach clean-ups and drives near you. Check in with a QR code to earn Karma.',
  },
] as const;

/** One place for everything people in Goa do for each other beyond paid jobs. */
export default function Community() {
  const rides = useAsync(() => api.listMyRides(), []);
  const skills = useAsync(() => api.listMySkills(), []);
  const upcoming = [...(rides.data?.driving ?? []), ...(rides.data?.riding ?? [])].filter(
    (r) => r.status === 'open' || r.status === 'full',
  ).length;
  const waiting = (skills.data?.sessions ?? []).filter(
    (s) => s.status === 'requested' && s.role === 'provider',
  ).length;
  const badgeFor = (href: string) =>
    href === '/rides' && upcoming
      ? `${upcoming} upcoming`
      : href === '/skills' && waiting
        ? `${waiting} new request${waiting === 1 ? '' : 's'}`
        : null;
  return (
    <Screen
      refreshing={rides.refreshing}
      onRefresh={() => {
        rides.refresh();
        skills.reload();
      }}
    >
      <Card tone="brand">
        <Text variant="title">Goa helps Goa 🤝</Text>
        <Text tone="soft" style={{ marginTop: space.xs }}>
          Share trips, swap skills and tell others which places treat people well. Every good deed
          helps your level and badges.
        </Text>
      </Card>
      {SECTIONS.map((s) => {
        const badge = badgeFor(s.href);
        return (
          <Card key={s.href} onPress={() => router.push(s.href)} accessibilityLabel={s.title}>
            <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
              <Text style={{ fontSize: 34, lineHeight: 40 }}>{s.icon}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="heading">{s.title}</Text>
                  {badge ? <Badge label={badge} tone="marigold" /> : null}
                </Row>
                <Text variant="small" tone="soft">
                  {s.body}
                </Text>
              </View>
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
