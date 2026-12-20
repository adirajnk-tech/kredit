import { router } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage, type GeoPoint, type PlaceKind } from '@/api';
import { PlaceScore } from '@/components/PlaceScore';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  Field,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { km } from '@/lib/format';
import { nearestSpot } from '@/lib/goa-places';
import { currentLocation, PANAJI } from '@/lib/location';
import { PLACE_KIND_LABEL } from '@/lib/places';
import { useMe } from '@/state/session';
import { useAsync } from '@/state/use-async';

/** Hotels, homestays, villas and shops, rated by guests and by the people who work there. */
export default function Places() {
  const me = useMe();
  const [near, setNear] = useState<GeoPoint>(me.user.home ?? me.worker?.location ?? PANAJI);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<PlaceKind | undefined>();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [newKind, setNewKind] = useState<PlaceKind>('homestay');
  const [error, setError] = useState<string | null>(null);
  const list = useAsync(
    () => api.searchPlaces({ near, q: query || undefined, kind }),
    [near.lat, near.lng, query, kind],
  );

  const add = async () => {
    setError(null);
    // A place is pinned where the person is standing, which also stops fake far-away places.
    const here = await currentLocation();
    const at = here ?? near;
    try {
      const { place } = await api.addPlace({
        name: name.trim(),
        kind: newKind,
        area: nearestSpot(at).label,
        location: { lat: at.lat, lng: at.lng },
      });
      setAdding(false);
      setName('');
      router.push(`/places/${place.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen refreshing={list.refreshing} onRefresh={list.refresh}>
      <Card tone="info">
        <Text variant="small" tone="soft">
          Workers rate how a place treats its staff, guests rate their stay. Ratings written at the
          place count more. Be fair: no names or phone numbers in reviews.
        </Text>
      </Card>
      <Field
        label="Search"
        value={q}
        onChangeText={setQ}
        onSubmitEditing={() => setQuery(q.trim())}
        onBlur={() => setQuery(q.trim())}
        placeholder="Name or area"
        returnKeyType="search"
      />
      <Row wrap gap={space.xs}>
        <Chip label="All" selected={!kind} onPress={() => setKind(undefined)} />
        {(Object.keys(PLACE_KIND_LABEL) as PlaceKind[]).map((k) => (
          <Chip
            key={k}
            label={PLACE_KIND_LABEL[k]}
            selected={kind === k}
            onPress={() => setKind(k)}
          />
        ))}
        <Chip
          label="📍 Near me"
          onPress={async () => {
            const here = await currentLocation();
            if (here) setNear({ lat: here.lat, lng: here.lng });
          }}
        />
      </Row>
      {list.loading && !list.data ? <Loading label="Finding places" /> : null}
      {list.error ? <ErrorBanner message={list.error} onRetry={list.reload} /> : null}
      {list.data?.length === 0 ? (
        <EmptyState
          icon="🏨"
          title="No places here yet"
          body="Add the place you work at or stayed in."
        />
      ) : null}
      {list.data?.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/places/${p.id}`)} accessibilityLabel={p.name}>
          <Text variant="heading">{p.name}</Text>
          <Text variant="small" tone="soft">
            {PLACE_KIND_LABEL[p.kind]}
            {p.area ? ` · ${p.area}` : ''}
            {p.distanceKm != null ? ` · ${km(p.distanceKm)}` : ''}
          </Text>
          <Row wrap gap={space.md} style={{ marginTop: space.sm, alignItems: 'flex-start' }}>
            <PlaceScore title="Guests" score={p.guests} />
            <PlaceScore title="Workers" score={p.workers} />
          </Row>
        </Card>
      ))}

      <SectionTitle title="Missing a place?" />
      {adding ? (
        <Card style={{ gap: space.md }}>
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            maxLength={120}
            placeholder="e.g. Sea Breeze Homestay"
          />
          <Row wrap gap={space.xs}>
            {(Object.keys(PLACE_KIND_LABEL) as PlaceKind[]).map((k) => (
              <Chip
                key={k}
                label={PLACE_KIND_LABEL[k]}
                selected={newKind === k}
                onPress={() => setNewKind(k)}
              />
            ))}
          </Row>
          <Text variant="small" tone="muted">
            Add it while you are there: we pin it to your current location.
          </Text>
          {error ? <ErrorBanner message={error} /> : null}
          <Button title="Add place" disabled={name.trim().length < 2} onPress={add} />
        </Card>
      ) : (
        <Button title="Add a place" icon="➕" variant="secondary" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
