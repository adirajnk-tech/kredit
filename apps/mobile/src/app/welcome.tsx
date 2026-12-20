import { router } from 'expo-router';
import { View } from 'react-native';
import { isDemo } from '@/api';
import { Button, Card, Row, Screen, Stack, Text } from '@/design/components';
import { color, radius, space } from '@/design/tokens';

const POINTS = [
  {
    icon: '🧾',
    title: 'Every paid job counts',
    body: 'Finish a job, get paid on UPI, get rated. That becomes Karma.',
  },
  {
    icon: '📈',
    title: 'Karma opens doors',
    body: 'More Karma means more work offers, better clients, and a record you own.',
  },
  {
    icon: '🛡️',
    title: 'Hard to fake',
    body: 'Only confirmed payments count. GPS, codes and fraud checks keep it honest.',
  },
];

export default function Welcome() {
  return (
    <Screen>
      <View style={{ alignItems: 'center', paddingTop: space.xxl, gap: space.md }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: radius.xl,
            backgroundColor: color.brand,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: color.white, fontSize: 44, fontWeight: '900' }}>K</Text>
        </View>
        <Text variant="display" center>
          KREDIT
        </Text>
        <Text variant="title" tone="brand" center>
          Earn Karma, Get Kredit.
        </Text>
        <Text tone="soft" center style={{ maxWidth: 360 }}>
          Your work, finally on record. Hire trusted local workers, or build a reputation that
          follows you.
        </Text>
      </View>
      <Stack gap={space.sm} style={{ marginTop: space.xl }}>
        {POINTS.map((p) => (
          <Card key={p.title}>
            <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
              <Text style={{ fontSize: 28, lineHeight: 34 }}>{p.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text variant="heading">{p.title}</Text>
                <Text tone="soft">{p.body}</Text>
              </View>
            </Row>
          </Card>
        ))}
      </Stack>
      <Stack style={{ marginTop: space.xl }}>
        <Button title="Get started" onPress={() => router.push('/sign-in')} />
        <Text variant="small" tone="muted" center>
          {isDemo
            ? 'Demo mode: use any number. No SMS is sent.'
            : 'Free during the pilot in North Goa and Pune.'}
        </Text>
      </Stack>
    </Screen>
  );
}
