import { View } from 'react-native';
import type { Progress } from '@/api';
import { Card, Meter, Row, Text } from '@/design/components';
import { color, radius, space } from '@/design/tokens';
import { relative } from '@/lib/format';

/** Level, streak and the next step, in plain words. No points or formulas. */
export function LevelCard({ progress }: { progress: Progress }) {
  return (
    <Card tone="marigold" accessibilityLabel={`Level ${progress.level}, ${progress.levelName}`}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" tone="marigold">
            LEVEL {progress.level}
          </Text>
          <Text variant="title">{progress.levelName}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 28, lineHeight: 34 }}>{progress.streakWeeks ? '🔥' : '🌱'}</Text>
          <Text variant="small" tone="soft">
            {progress.streakWeeks ? `${progress.streakWeeks}-week streak` : 'Start a streak'}
          </Text>
        </View>
      </Row>
      <View style={{ marginTop: space.md, gap: space.xs }}>
        <Meter value={progress.toNextLevel} tone="marigold" />
        <Text variant="small" tone="soft">
          {progress.nextLevelName
            ? `Keep working, sharing and helping to reach ${progress.nextLevelName}.`
            : 'You reached the top level. Goa is proud of you!'}
        </Text>
      </View>
    </Card>
  );
}

export function QuestList({ progress }: { progress: Progress }) {
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="heading">This week's quests</Text>
        <Text variant="small" tone="muted">
          New quests {relative(progress.questsResetAt)}
        </Text>
      </Row>
      {progress.quests.map((q, i) => (
        <View
          key={q.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            paddingVertical: space.sm,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: color.line,
            marginTop: i ? 0 : space.sm,
          }}
          accessibilityLabel={`${q.title}: ${q.done ? 'done' : `${q.progress} of ${q.goal}`}`}
        >
          <Text style={{ fontSize: 22, lineHeight: 28 }}>{q.done ? '✅' : q.icon}</Text>
          <View style={{ flex: 1, gap: space.xs }}>
            <Text
              variant="bodyStrong"
              style={q.done ? { textDecorationLine: 'line-through', color: color.inkMuted } : null}
            >
              {q.title}
            </Text>
            {q.goal > 1 && !q.done ? <Meter value={q.progress / q.goal} /> : null}
          </View>
          <Text variant="small" tone={q.done ? 'success' : 'soft'}>
            {q.done ? 'Done' : `${q.progress}/${q.goal}`}
          </Text>
        </View>
      ))}
    </Card>
  );
}

export function BadgeGrid({ progress }: { progress: Progress }) {
  const earned = progress.badges.filter((b) => b.earned).length;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="heading">Badges</Text>
        <Text variant="small" tone="muted">
          {earned} of {progress.badges.length}
        </Text>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm }}>
        {progress.badges.map((b) => (
          <View
            key={b.id}
            accessibilityLabel={`${b.title}. ${b.earned ? 'Earned' : b.description}`}
            style={{
              width: '31%',
              minWidth: 92,
              flexGrow: 1,
              alignItems: 'center',
              padding: space.sm,
              borderRadius: radius.md,
              backgroundColor: b.earned ? color.marigoldSoft : color.paper,
              opacity: b.earned ? 1 : 0.6,
            }}
          >
            <Text style={{ fontSize: 26, lineHeight: 32 }}>{b.earned ? b.icon : '🔒'}</Text>
            <Text variant="small" center style={{ fontWeight: '700' }}>
              {b.title}
            </Text>
            <Text variant="caption" tone="muted" center>
              {b.description}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
