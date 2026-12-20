import { router } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage, type NamedPoint, type Ride } from '@/api';
import { RideCard } from '@/components/RideCard';
import { SpotPicker } from '@/components/SpotPicker';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { useAsync } from '@/state/use-async';

/** Find someone already driving your way, or offer the empty seats in your own trip. */
export default function Rides() {
  const mine = useAsync(() => api.listMyRides(), [], { pollMs: 5000 });
  const [from, setFrom] = useState<NamedPoint | null>(null);
  const [to, setTo] = useState<NamedPoint | null>(null);
  const [found, setFound] = useState<Ride[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    if (!from || !to) return;
    setError(null);
    try {
      setFound(await api.searchRides({ from, to }));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const active = (r: Ride) => r.status === 'open' || r.status === 'full';
  const driving = (mine.data?.driving ?? []).filter(active);
  const riding = mine.data?.riding ?? [];
  return (
    <Screen refreshing={mine.refreshing} onRefresh={mine.refresh}>
      <Card tone="info">
        <Text variant="bodyStrong">Share trips you are already making</Text>
        <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
          KREDIT rides are not taxis. Riders share only the fuel cost, worked out by the app, or
          ride free so the driver earns Karma. Up to 4 shared trips a day.
        </Text>
      </Card>

      {riding.length || driving.length ? <SectionTitle title="My rides" /> : null}
      {riding.map((r) => (
        <RideCard key={`r-${r.id}`} ride={r} tag="I'm riding" />
      ))}
      {driving.map((r) => (
        <RideCard key={`d-${r.id}`} ride={r} tag="I'm driving" />
      ))}

      <SectionTitle title="Find a ride" />
      <Card style={{ gap: space.md }}>
        <SpotPicker label="From" value={from} onChange={setFrom} />
        <SpotPicker label="To" value={to} onChange={setTo} allowHere={false} />
        <Button
          title="Find rides going my way"
          icon="🔎"
          disabled={!from || !to}
          onPress={search}
        />
      </Card>
      {error ? <ErrorBanner message={error} onRetry={search} /> : null}
      {found && found.length === 0 ? (
        <EmptyState
          icon="🛣️"
          title="No rides on this route yet"
          body="Try again a bit later, or share this route with friends on WhatsApp."
        />
      ) : null}
      {found?.map((r) => (
        <RideCard key={r.id} ride={r} />
      ))}

      <Button
        title="Offer seats in my trip"
        icon="🚗"
        variant="secondary"
        onPress={() => router.push('/rides/new')}
      />
    </Screen>
  );
}
