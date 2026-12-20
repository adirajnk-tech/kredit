import { useLocalSearchParams } from 'expo-router';
import { Platform, Share, View } from 'react-native';
import { api } from '@/api';
import { BandBadge, KarmaRing } from '@/components/KarmaRing';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorBanner,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Stars,
  Text,
} from '@/design/components';
import { color, space } from '@/design/tokens';
import { categoryIcon, categoryName, useCategories } from '@/lib/categories';
import { relative, shortDate } from '@/lib/format';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

/** Public Karma card: what anyone can see. No phone, UPI ID, earnings or exact location. */
export default function WorkerCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const categories = useCategories();
  const toast = useToast();
  const card = useAsync(() => api.getPublicWorker(id), [id]);
  if (card.loading && !card.data) return <Loading />;
  if (!card.data)
    return (
      <Screen>
        <ErrorBanner message={card.error ?? 'Not found'} onRetry={card.reload} />
      </Screen>
    );
  const w = card.data;
  const share = async () => {
    const message = `${w.displayName} has ${w.karma.score} Karma on KREDIT (${w.passport.lifetimePaidJobs} verified paid jobs). ${w.shareUrl}`;
    if (Platform.OS === 'web') {
      await globalThis.navigator?.clipboard?.writeText(message).catch(() => undefined);
      toast('Link copied');
    } else {
      await Share.share({ message });
    }
  };
  return (
    <Screen>
      <Card style={{ alignItems: 'center', gap: space.sm }}>
        <Avatar name={w.displayName} size={72} />
        <Text variant="title" center>
          {w.displayName}
        </Text>
        {w.headline ? (
          <Text tone="soft" center>
            {w.headline}
          </Text>
        ) : null}
        <Row>
          <BandBadge band={w.karma.band} />
          {w.area ? <Badge label={`📍 ${w.area}`} /> : null}
        </Row>
        <KarmaRing score={w.karma.score} band={w.karma.band} size={140} />
        {w.karma.underReview ? <Badge label="Some activity under review" tone="warning" /> : null}
        <Row style={{ alignSelf: 'stretch', marginTop: space.sm }}>
          {[
            [String(w.passport.lifetimePaidJobs), 'paid jobs'],
            [
              w.passport.averageStars ? `${w.passport.averageStars.toFixed(1)}★` : '–',
              `${w.passport.ratingsCount} ratings`,
            ],
            [shortDate(w.memberSince), 'member since'],
          ].map(([v, l]) => (
            <View key={l} style={{ flex: 1, alignItems: 'center' }}>
              <Text variant="heading">{v}</Text>
              <Text variant="small" tone="soft">
                {l}
              </Text>
            </View>
          ))}
        </Row>
      </Card>
      <SectionTitle title="Skills" />
      <Row wrap>
        {w.skills.map((s) => (
          <Badge
            key={s}
            label={`${categoryIcon(categories.find((c) => c.slug === s))} ${categoryName(categories, s)}`}
            tone="brand"
          />
        ))}
      </Row>
      <SectionTitle title="Recent ratings" />
      {w.recentRatings.length === 0 ? <Text tone="muted">No ratings yet.</Text> : null}
      {w.recentRatings.map((r) => (
        <Card key={r.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stars value={r.stars} />
            <Text variant="small" tone="muted">
              {relative(r.createdAt)}
            </Text>
          </Row>
          {r.comment ? <Text style={{ marginTop: space.xs }}>“{r.comment}”</Text> : null}
          {r.tags.length ? (
            <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
              {r.tags.map((t) => t.replace(/_/g, ' ')).join(' · ')}
            </Text>
          ) : null}
        </Card>
      ))}
      <Button title="Share Karma card" variant="secondary" onPress={share} />
      <Text variant="small" tone="muted" center style={{ color: color.inkMuted }}>
        Karma is a reputation score from verified paid jobs. It is not a credit score.
      </Text>
    </Screen>
  );
}
