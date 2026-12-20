import { View } from 'react-native';
import type { PlaceScore as Score } from '@/api';
import { Badge, Row, Stars, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { NEGATIVE_TAGS, tagLabel } from '@/lib/places';

/** One side of a place's rating: by guests, or by the people who work there. */
export function PlaceScore({ title, score }: { title: string; score: Score }) {
  return (
    <View style={{ flex: 1, minWidth: 150, gap: space.xs }}>
      <Text variant="caption" tone="soft">
        {title.toUpperCase()}
      </Text>
      {score.stars ? (
        <Row gap={space.xs}>
          <Text variant="heading">{score.stars.toFixed(1)}</Text>
          <Stars value={score.stars} />
          <Text variant="small" tone="muted">
            ({score.count})
          </Text>
        </Row>
      ) : (
        <Text variant="small" tone="muted">
          No ratings yet
        </Text>
      )}
      <Row wrap gap={space.xs}>
        {score.tags.map((t) => (
          <Badge key={t} label={tagLabel(t)} tone={NEGATIVE_TAGS.has(t) ? 'warning' : 'success'} />
        ))}
      </Row>
    </View>
  );
}
