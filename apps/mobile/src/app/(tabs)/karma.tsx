import { router } from 'expo-router';
import { View } from 'react-native';
import { api, type KarmaEvent } from '@/api';
import { KarmaRing } from '@/components/KarmaRing';
import { BadgeGrid, LevelCard, QuestList } from '@/components/ProgressCard';
import {
  Button,
  Card,
  ErrorBanner,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { bandColor, color, space } from '@/design/tokens';
import { KARMA, nextBand } from '@/domain/karma';
import { relative, rupees } from '@/lib/format';
import { useMe } from '@/state/session';
import { useAsync } from '@/state/use-async';

const SOURCE_ICON: Record<KarmaEvent['source'], string> = {
  job: '🧾',
  on_time: '⏱️',
  no_show: '🚫',
  dispute: '⚖️',
  event: '🌱',
  ride: '🚗',
  skill: '🎓',
  vouch: '🤝',
  admin_adjustment: '🛠️',
};

/** Plain guidance only. How Karma is weighed stays private, so it cannot be gamed. */
const TIPS = [
  ['✅', 'Ask every customer to record the UPI payment', 'Only confirmed payments count.'],
  ['⏱️', 'Arrive on time and start with the code', 'Being on time always helps.'],
  ['⭐', 'Do great work', 'Happy customers and good ratings grow your Karma.'],
  ['🌱', 'Join community events', 'Clean-ups and drives near you count too.'],
  ['🚗', 'Share a ride or teach a skill', 'Helping people in Goa is noticed.'],
  ['🤝', 'Work for many customers', 'Variety counts more than repeat jobs for one person.'],
] as const;

export default function Karma() {
  const me = useMe();
  const karma = useAsync(() => api.getKarma(), []);
  const passport = useAsync(() => api.getPassport(), []);
  const progress = useAsync(() => api.getProgress(), []);
  if (karma.loading && !karma.data) return <Loading label="Loading your Karma" />;
  if (karma.error && !karma.data) {
    return (
      <Screen>
        <ErrorBanner message={karma.error} onRetry={karma.reload} />
      </Screen>
    );
  }
  const k = karma.data!;
  const next = nextBand(k.score);
  const p = passport.data;
  return (
    <Screen
      refreshing={karma.refreshing}
      onRefresh={() => {
        karma.refresh();
        passport.reload();
        progress.reload();
      }}
    >
      <Card style={{ alignItems: 'center', gap: space.sm }}>
        <KarmaRing score={k.score} band={k.band} />
        <Text variant="heading" center>
          {next
            ? `${next.needed} points to ${bandColor[next.band].label}`
            : 'You are in the Top band 🎉'}
        </Text>
        <Text tone="soft" center variant="small">
          Your Karma shows your recent work. Keep working well to keep it high.
        </Text>
        {k.frozen ? (
          <Card tone="warning" style={{ alignSelf: 'stretch' }}>
            <Text>
              Your Karma is paused while our team reviews some activity. Contact support if you
              think this is a mistake.
            </Text>
          </Card>
        ) : null}
        <Row style={{ alignSelf: 'stretch', marginTop: space.sm }} gap={space.xs}>
          {KARMA.bands
            .slice()
            .reverse()
            .map((b) => (
              <View key={b.band} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <View
                  style={{
                    height: 6,
                    alignSelf: 'stretch',
                    borderRadius: 3,
                    backgroundColor: k.score >= b.min ? bandColor[b.band].fg : color.line,
                  }}
                />
                <Text
                  variant="caption"
                  style={{ color: k.band === b.band ? bandColor[b.band].fg : color.inkMuted }}
                >
                  {bandColor[b.band].label}
                </Text>
              </View>
            ))}
        </Row>
      </Card>

      {progress.data ? <LevelCard progress={progress.data} /> : null}
      {progress.data ? <QuestList progress={progress.data} /> : null}

      {p ? (
        <Card onPress={() => router.push('/passport')} accessibilityLabel="Open Work Passport">
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">🛂 Work Passport</Text>
            <Text tone="brand" variant="small" style={{ fontWeight: '700' }}>
              Open ›
            </Text>
          </Row>
          <Row style={{ marginTop: space.md }}>
            {[
              [String(p.lifetimePaidJobs), 'paid jobs'],
              [p.averageStars ? p.averageStars.toFixed(1) : '–', 'avg rating'],
              [rupees(p.lifetimeEarnedPaise), 'earned'],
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
      ) : null}

      <Button
        title="Share my Karma card"
        variant="secondary"
        onPress={() => router.push(`/worker/${me.user.id}`)}
      />

      <SectionTitle title="How you earned it" />
      <Card>
        {k.events.length === 0 ? (
          <Text tone="soft">Finish your first paid job to start earning Karma.</Text>
        ) : (
          k.events.map((e, i) => (
            <View
              key={e.id}
              style={{
                paddingVertical: space.sm,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: color.line,
              }}
            >
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Row gap={space.sm} style={{ flex: 1, alignItems: 'flex-start' }}>
                  <Text style={{ fontSize: 20, lineHeight: 24 }}>
                    {SOURCE_ICON[e.source] ?? '•'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{e.reason}</Text>
                    <Text variant="small" tone="muted">
                      {relative(e.createdAt)}
                    </Text>
                  </View>
                </Row>
                <Text variant="heading" tone={e.points >= 0 ? 'success' : 'danger'}>
                  {e.points >= 0 ? '+' : ''}
                  {e.points}
                </Text>
              </Row>
            </View>
          ))
        )}
      </Card>

      <SectionTitle title="Grow your Karma" />
      <Card>
        {TIPS.map(([icon, title, body], i) => (
          <Row
            key={title}
            gap={space.md}
            style={{
              paddingVertical: space.sm,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: color.line,
              alignItems: 'flex-start',
            }}
          >
            <Text style={{ fontSize: 20, lineHeight: 24 }}>{icon}</Text>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{title}</Text>
              <Text variant="small" tone="soft">
                {body}
              </Text>
            </View>
          </Row>
        ))}
      </Card>

      {progress.data ? <BadgeGrid progress={progress.data} /> : null}

      <Card tone="info">
        <Text variant="bodyStrong">Karma is a reputation, not a loan score</Text>
        <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
          It grows only from real, paid work and good deeds, and nobody can buy or transfer it.
        </Text>
      </Card>
    </Screen>
  );
}
