import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ScoreBreakdown, SuggestedWorker } from '@/api';
import { BandBadge } from '@/components/KarmaRing';
import { Avatar, Badge, Card, Meter, Row, Text } from '@/design/components';
import { color, space } from '@/design/tokens';
import { bandFor } from '@/domain/karma';
import { MATCH_WEIGHTS, SIGNAL_LABELS, topReasons } from '@/domain/matching';
import { km } from '@/lib/format';

/** Names of workers seen in suggestions, so offer lists can show names instead of ids. */
export const workerNames = new Map<string, string>();

/** One ranked worker with the reasons for their rank, so the choice is explainable. */
export function WorkerSuggestion({
  worker,
  rank,
  selected,
  onToggle,
}: {
  worker: SuggestedWorker;
  rank: number;
  selected: boolean;
  onToggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (worker.displayName) workerNames.set(worker.workerId, worker.displayName);
  const reasons = topReasons(worker.scoreBreakdown);
  return (
    <Card
      tone={selected ? 'brand' : 'card'}
      style={selected ? { borderWidth: 2, borderColor: color.brand } : undefined}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={`Select ${worker.displayName}`}
      >
        <Row gap={space.md}>
          <Avatar name={worker.displayName} size={48} tone={rank === 1 ? 'marigold' : 'brand'} />
          <View style={{ flex: 1, gap: 2 }}>
            <Row>
              <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                {worker.displayName ?? 'Worker'}
              </Text>
              {rank === 1 ? <Badge label="BEST MATCH" tone="marigold" /> : null}
            </Row>
            <Row wrap gap={space.xs}>
              <BandBadge band={bandFor(worker.karmaScore)} />
              <Text variant="small" tone="soft">
                Karma {worker.karmaScore} · {worker.lifetimePaidJobs} jobs · {km(worker.distanceKm)}
              </Text>
            </Row>
          </View>
          <Text
            variant="title"
            tone="brand"
            accessibilityLabel={selected ? 'Selected' : 'Not selected'}
          >
            {selected ? '☑' : '☐'}
          </Text>
        </Row>
      </Pressable>
      <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
        {worker.hiredByContact ? (
          <Badge label="👥 Someone you know hired them" tone="success" />
        ) : null}
        {worker.isNewWorker ? (
          <Badge label="🌱 New on KREDIT: give them a chance" tone="info" />
        ) : null}
        {reasons.map((r) => (
          <Badge key={r} label={r} tone="neutral" />
        ))}
      </Row>
      <Row style={{ marginTop: space.sm, justifyContent: 'space-between' }}>
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" hitSlop={8}>
          <Text variant="small" tone="brand" style={{ fontWeight: '700' }}>
            {open ? 'Hide score' : 'Why this rank?'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push(`/worker/${worker.workerId}`)}
          accessibilityRole="link"
          hitSlop={8}
        >
          <Text variant="small" tone="brand" style={{ fontWeight: '700' }}>
            View Karma card ›
          </Text>
        </Pressable>
      </Row>
      {open ? (
        <View style={{ marginTop: space.sm, gap: space.xs }}>
          {(Object.keys(MATCH_WEIGHTS) as (keyof ScoreBreakdown)[]).map((k) => (
            <Row key={k} gap={space.sm}>
              <Text variant="small" style={{ width: 110 }}>
                {SIGNAL_LABELS[k]} ({Math.round(MATCH_WEIGHTS[k] * 100)}%)
              </Text>
              <Meter value={worker.scoreBreakdown[k]} />
              <Text variant="small" tone="soft" style={{ width: 36, textAlign: 'right' }}>
                {Math.round(worker.scoreBreakdown[k] * 100)}
              </Text>
            </Row>
          ))}
          <Text variant="small" tone="muted">
            Match score {Math.round(worker.matchScore * 100)}/100. Ratings use a confidence bound,
            so a newcomer with few ratings still gets a fair chance.
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
