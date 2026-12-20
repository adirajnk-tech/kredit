import { router } from 'expo-router';
import { Linking, View } from 'react-native';
import { isDemo } from '@/api';
import { SosButton } from '@/components/SosButton';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  KeyValue,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { categoryName, useCategories } from '@/lib/categories';
import { shortDate } from '@/lib/format';
import { useMe, useSession } from '@/state/session';

const LANG = { en: 'English', hi: 'हिन्दी', kok: 'कोंकणी', mr: 'मराठी' } as const;

export default function MeScreen() {
  const me = useMe();
  const { signOut } = useSession();
  const categories = useCategories();
  const u = me.user;
  const w = me.worker;
  return (
    <Screen>
      <Card>
        <Row gap={space.md}>
          <Avatar name={u.displayName} size={60} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{u.displayName}</Text>
            <Text tone="soft">{u.phone ?? u.email}</Text>
            <Row wrap gap={space.xs} style={{ marginTop: space.xs }}>
              {u.roles.map((r) => (
                <Badge key={r} label={r} tone={r === 'leader' ? 'marigold' : 'brand'} />
              ))}
            </Row>
          </View>
        </Row>
        <Divider />
        <KeyValue label="Area" value={u.area ?? '–'} />
        <KeyValue label="Language" value={LANG[u.language]} />
        <KeyValue label="Member since" value={shortDate(u.createdAt)} />
      </Card>

      <SectionTitle
        title="Work profile"
        action={
          <Button
            title={w ? 'Edit' : 'Set up'}
            size="sm"
            variant="ghost"
            onPress={() => router.push(w ? '/worker-setup' : '/worker-setup?first=1')}
          />
        }
      />
      {w ? (
        <Card>
          {w.headline ? <Text variant="bodyStrong">{w.headline}</Text> : null}
          <Text tone="soft" variant="small" style={{ marginTop: space.xs }}>
            {w.skills.map((s) => categoryName(categories, s)).join(' · ')}
          </Text>
          <Divider />
          <KeyValue label="UPI ID" value={w.upiVpa ?? 'Not set'} />
          <KeyValue label="Travel up to" value={`${w.radiusKm} km`} />
          <KeyValue label="Status" value={w.isAvailable ? 'Available' : 'Offline'} />
          <View style={{ marginTop: space.sm }}>
            <Button
              title="View my public Karma card"
              variant="secondary"
              onPress={() => router.push(`/worker/${u.id}`)}
            />
          </View>
        </Card>
      ) : (
        <Card tone="marigold">
          <Text>Want work? Add your skills and UPI ID to start getting offers.</Text>
        </Card>
      )}

      <SectionTitle title="Trust and safety" />
      <Card onPress={() => router.push('/verification')} accessibilityLabel="Get verified">
        <Row gap={space.md}>
          <Text style={{ fontSize: 26 }}>🪪</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Get verified</Text>
            <Text variant="small" tone="soft">
              Badges on your Karma card help customers pick you.
            </Text>
          </View>
          <Text tone="muted">›</Text>
        </Row>
      </Card>
      <Card onPress={() => router.push('/privacy')} accessibilityLabel="Privacy and data">
        <Row gap={space.md}>
          <Text style={{ fontSize: 26 }}>🔒</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Privacy and data</Text>
            <Text variant="small" tone="soft">
              Your choices, emergency contact, download or delete your data.
            </Text>
          </View>
          <Text tone="muted">›</Text>
        </Row>
      </Card>
      <Card onPress={() => router.push('/support')} accessibilityLabel="Help and requests">
        <Row gap={space.md}>
          <Text style={{ fontSize: 26 }}>💬</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Help and requests</Text>
            <Text variant="small" tone="soft">
              Ask for help, report a problem, or make a data request.
            </Text>
          </View>
          <Text tone="muted">›</Text>
        </Row>
      </Card>
      <SosButton />

      <Button
        title="Help on WhatsApp"
        variant="ghost"
        onPress={() => Linking.openURL('https://wa.me/?text=KREDIT%20help').catch(() => undefined)}
      />
      <Button
        title="Sign out"
        variant="secondary"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
      <Text variant="small" tone="muted" center>
        KREDIT Goa pilot {isDemo ? '· demo mode' : ''} · v0.4
      </Text>
    </Screen>
  );
}
