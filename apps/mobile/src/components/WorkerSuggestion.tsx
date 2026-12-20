import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { SuggestedWorker } from '@/api';
import { BandBadge } from '@/components/KarmaRing';
import { Avatar, Badge, Card, Row, Text } from '@/design/components';
import { color, space } from '@/design/tokens';
import { bandFor } from '@/domain/karma';
import { km } from '@/lib/format';
import { BADGE_LABEL } from '@/lib/verification';

/** Names of workers seen in suggestions, so offer lists can show names instead of ids. */
export const workerNames = new Map<string, string>();

/**
 * One suggested worker with plain reasons for the suggestion. The app never shows the ranking
 * formula or its weights: people see "Very close to you", not numbers.
 */
export function WorkerSuggestion({
  worker,
  selected,
  onToggle,
}: {
  worker: SuggestedWorker;
  selected: boolean;
  onToggle: () => void;
}) {
  if (worker.displayName) workerNames.set(worker.workerId, worker.displayName);
  const best = worker.rank === 1;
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
          <Avatar name={worker.displayName} size={48} tone={best ? 'marigold' : 'brand'} />
          <View style={{ flex: 1, gap: 2 }}>
            <Row>
              <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                {worker.displayName ?? 'Worker'}
              </Text>
              {best ? <Badge label="BEST MATCH" tone="marigold" /> : null}
            </Row>
            <Row wrap gap={space.xs}>
              <BandBadge band={bandFor(worker.karmaScore)} />
              <Text variant="small" tone="soft">
                {worker.lifetimePaidJobs} jobs · {km(worker.distanceKm)}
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
        {(worker.badges ?? []).map((b) => (
          <Badge key={b} label={BADGE_LABEL[b as keyof typeof BADGE_LABEL] ?? b} tone="success" />
        ))}
        {worker.reasons.map((r) => (
          <Badge key={r} label={r} tone="neutral" />
        ))}
      </Row>
      <Row style={{ marginTop: space.sm, justifyContent: 'flex-end' }}>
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
    </Card>
  );
}
