import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, type Perspective } from '@/api';
import { PlaceScore } from '@/components/PlaceScore';
import { ReportButton } from '@/components/ReportButton';
import {
  Badge,
  Button,
  Card,
  Chip,
  ErrorBanner,
  Field,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Stars,
  Text,
} from '@/design/components';
import { color, space } from '@/design/tokens';
import { relative } from '@/lib/format';
import { currentLocation } from '@/lib/location';
import { PLACE_KIND_LABEL, tagLabel } from '@/lib/places';
import { useMe } from '@/state/session';
import { useAsync } from '@/state/use-async';

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const isWorker = me.user.roles.includes('worker');
  const place = useAsync(() => api.getPlace(id), [id]);
  const [perspective, setPerspective] = useState<Perspective>(isWorker ? 'worker' : 'guest');
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  if (place.loading && !place.data) return <Loading label="Loading place" />;
  if (!place.data) {
    return (
      <Screen>
        <ErrorBanner message={place.error ?? 'Place not found'} onRetry={place.reload} />
      </Screen>
    );
  }
  const p = place.data;
  const toggle = (t: string) =>
    setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t].slice(0, 8));

  const submit = async () => {
    setError(null);
    setSaved(null);
    const here = await currentLocation();
    try {
      const r = await api.reviewPlace(p.id, {
        perspective,
        stars,
        tags,
        comment: comment.trim() || null,
        location: here ? { lat: here.lat, lng: here.lng } : null,
      });
      setSaved(
        r.verifiedVisit
          ? 'Thanks! Your rating is marked as written at the place.'
          : 'Thanks! Your rating is saved.',
      );
      setStars(0);
      setTags([]);
      setComment('');
      place.reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen refreshing={place.refreshing} onRefresh={place.refresh}>
      <Card>
        <Text variant="title">{p.name}</Text>
        <Text tone="soft">
          {PLACE_KIND_LABEL[p.kind]}
          {p.area ? ` · ${p.area}` : ''}
        </Text>
        <Row wrap gap={space.md} style={{ marginTop: space.md, alignItems: 'flex-start' }}>
          <PlaceScore title="Rated by guests" score={p.guests} />
          <PlaceScore title="Rated by workers" score={p.workers} />
        </Row>
        <View style={{ marginTop: space.sm }}>
          <ReportButton targetType="place" targetId={p.id} what="this place" />
        </View>
      </Card>

      <SectionTitle title="Rate this place" />
      <Card style={{ gap: space.md }}>
        <Row gap={space.xs}>
          <Chip
            label="🛏️ I stayed or ate here"
            selected={perspective === 'guest'}
            onPress={() => {
              setPerspective('guest');
              setTags([]);
            }}
          />
          {isWorker ? (
            <Chip
              label="🧹 I worked here"
              selected={perspective === 'worker'}
              onPress={() => {
                setPerspective('worker');
                setTags([]);
              }}
            />
          ) : null}
        </Row>
        <Row gap={space.xs}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip key={n} label={`${n}★`} selected={stars === n} onPress={() => setStars(n)} />
          ))}
        </Row>
        <Row wrap gap={space.xs}>
          {p.tagOptions[perspective].map((t) => (
            <Chip
              key={t}
              label={tagLabel(t)}
              selected={tags.includes(t)}
              onPress={() => toggle(t)}
            />
          ))}
        </Row>
        <Field
          label="Comment (optional)"
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={1000}
          placeholder="What should others know? No names or phone numbers."
        />
        {saved ? <Text tone="success">{saved}</Text> : null}
        {error ? <ErrorBanner message={error} /> : null}
        <Button title="Save rating" disabled={!stars} onPress={submit} />
        <Text variant="small" tone="muted">
          Your rating shows your first name only. One rating per person: writing again replaces it.
        </Text>
      </Card>

      {p.recent.length ? <SectionTitle title="Recent reviews" /> : null}
      {p.recent.map((r, i) => (
        <View
          key={r.id}
          style={{
            paddingVertical: space.sm,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: color.line,
            gap: space.xs,
          }}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={space.xs}>
              <Stars value={r.stars} size={14} />
              <Text variant="small" tone="soft">
                {r.by}
                {r.mine ? ' (you)' : ''} · {r.perspective === 'worker' ? 'worked here' : 'guest'}
              </Text>
            </Row>
            <Text variant="small" tone="muted">
              {relative(r.at)}
            </Text>
          </Row>
          {r.verifiedVisit ? <Badge label="📍 Written at the place" tone="success" /> : null}
          {r.comment ? <Text>{r.comment}</Text> : null}
          <Row wrap gap={space.xs}>
            {r.tags.map((t) => (
              <Badge key={t} label={tagLabel(t)} />
            ))}
          </Row>
          {r.mine ? null : (
            <ReportButton targetType="place_review" targetId={r.id} what="this review" />
          )}
        </View>
      ))}
    </Screen>
  );
}
