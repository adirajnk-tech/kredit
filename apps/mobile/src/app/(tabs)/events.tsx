import { router } from 'expo-router';
import { View } from 'react-native';
import { api, type CommunityEvent } from '@/api';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { dateTime, relative } from '@/lib/format';
import { PANAJI } from '@/lib/location';
import { useMe } from '@/state/session';
import { useAsync } from '@/state/use-async';

function EventCard({ event, tag }: { event: CommunityEvent; tag?: string }) {
  const live =
    new Date(event.startsAt).getTime() <= Date.now() &&
    new Date(event.endsAt).getTime() > Date.now();
  return (
    <Card onPress={() => router.push(`/event/${event.id}`)} accessibilityLabel={event.title}>
      <Row style={{ justifyContent: 'space-between' }}>
        {live ? (
          <Badge label="● HAPPENING NOW" tone="danger" />
        ) : (
          <Badge label={relative(event.startsAt)} tone="info" />
        )}
        <Badge label={`+${event.karmaPerPerson} Karma`} tone="marigold" />
      </Row>
      <Text variant="heading" style={{ marginTop: space.sm }}>
        {event.title}
      </Text>
      <Text variant="small" tone="soft">
        🕑 {dateTime(event.startsAt)} · 📍 {event.addressText ?? 'See map'}
      </Text>
      {tag ? (
        <View style={{ marginTop: space.sm }}>
          <Badge label={tag} tone="brand" />
        </View>
      ) : null}
    </Card>
  );
}

export default function Events() {
  const me = useMe();
  const near = me.user.home ?? me.worker?.location ?? PANAJI;
  const nearby = useAsync(() => api.listEvents(near), [near.lat, near.lng]);
  const mine = useAsync(() => api.listMyEvents(), []);
  const canLead = me.user.roles.includes('leader') || me.user.roles.includes('admin');
  const myIds = new Set(
    [...(mine.data?.leading ?? []), ...(mine.data?.joined ?? [])].map((e) => e.id),
  );
  return (
    <Screen
      refreshing={nearby.refreshing}
      onRefresh={() => {
        nearby.refresh();
        mine.reload();
      }}
    >
      <Card tone="brand">
        <Text variant="heading">🌱 Do good, earn Karma</Text>
        <Text tone="soft" variant="small">
          Join clean-ups and drives near you. Scan the leader’s QR code when you arrive and when you
          leave. Karma is added when the leader closes the event (up to 50 a month).
        </Text>
      </Card>
      {canLead ? (
        <Button
          title="Create an event"
          icon="＋"
          variant="secondary"
          onPress={() => router.push('/event/new')}
        />
      ) : null}

      {(mine.data?.leading.length ?? 0) + (mine.data?.joined.length ?? 0) > 0 ? (
        <SectionTitle title="Your events" />
      ) : null}
      {mine.data?.leading.map((e) => (
        <EventCard key={e.id} event={e} tag="You are the leader" />
      ))}
      {mine.data?.joined.map((e) => (
        <EventCard key={e.id} event={e} tag="Joined" />
      ))}

      <SectionTitle title="Near you" />
      {nearby.error ? <ErrorBanner message={nearby.error} onRetry={nearby.reload} /> : null}
      {nearby.loading && !nearby.data ? <Loading /> : null}
      {nearby.data && nearby.data.filter((e) => !myIds.has(e.id)).length === 0 ? (
        <EmptyState
          icon="📅"
          title="No events nearby"
          body="Check back soon, or ask a community leader to start one."
        />
      ) : null}
      {(nearby.data ?? [])
        .filter((e) => !myIds.has(e.id))
        .map((e) => (
          <EventCard key={e.id} event={e} />
        ))}
    </Screen>
  );
}
