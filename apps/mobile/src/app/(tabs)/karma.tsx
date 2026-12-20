import { router } from 'expo-router';
import { View } from 'react-native';
import { api, type KarmaEvent } from '@/api';
import { KarmaRing } from '@/components/KarmaRing';
import {
  Button,
  Card,
  ErrorBanner,
  Loading,
  Meter,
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
  admin_adjustment: '🛠️',
};

function explain(e: KarmaEvent): string | null {
  const w = e.weights as Record<string, number | string | null>;
  if (e.source !== 'job' || w.base === undefined) return null;
  const parts = [
    `${w.stars}★ = ${w.base}`,
    `size ×${w.value}`,
    `rater ×${w.rater}`,
    `repeat ×${w.repeat}`,
  ];
  if (w.blockedBy) parts.push(`blocked: ${w.blockedBy}`);
  return parts.join(' · ');
}

const TIPS = [
  ['✅', 'Ask every customer to record the UPI payment', 'Only confirmed payments count.'],
  ['⏱️', 'Arrive on time and start with the code', '+5 for every on-time start.'],
  ['⭐', 'Do great work', '5 stars earns 50 points on a ₹500 job.'],
  ['🌱', 'Join community events', 'Up to 50 Karma a month from clean-ups and drives.'],
  [
    '🤝',
    'Work for many customers',
    'Repeat jobs for the same customer earn less, so variety helps.',
  ],
] as const;

export default function Karma() {
  const me = useMe();
  const karma = useAsync(() => api.getKarma(), []);
  const passport = useAsync(() => api.getPassport(), []);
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
          Your score from the last {k.windowDays} days. Newer jobs count more, so keep working to
          keep it high.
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
                <Text variant="caption" tone="muted">
                  {b.min}+
                </Text>
              </View>
            ))}
        </Row>
      </Card>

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
                    {explain(e) ? (
                      <Text variant="small" tone="soft">
                        {explain(e)}
                      </Text>
                    ) : null}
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

      <Card tone="info">
        <Text variant="bodyStrong">How Karma is calculated</Text>
        <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
          Points = stars × job size × how trusted the rater is × repeat factor. Then the last 30
          days are added up, with newer points weighing more. Karma is a reputation score, not a
          credit score.
        </Text>
        <Row style={{ marginTop: space.sm }}>
          <Text variant="small" style={{ width: 70 }}>
            Score
          </Text>
          <Meter value={k.score / KARMA.max} tone="marigold" />
          <Text variant="small" tone="soft">
            {k.score}/1000
          </Text>
        </Row>
      </Card>
    </Screen>
  );
}
