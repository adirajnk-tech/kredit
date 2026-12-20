import { router } from 'expo-router';
import { View } from 'react-native';
import type { Task, TaskStatus } from '@/api';
import { Badge, Card, Row, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { categoryIcon, categoryName, useCategories } from '@/lib/categories';
import { dateTime, rupees } from '@/lib/format';

export const STATUS_LABEL: Record<
  TaskStatus,
  {
    label: string;
    tone: 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'marigold';
  }
> = {
  open: { label: 'Finding workers', tone: 'info' },
  offered: { label: 'Waiting for reply', tone: 'warning' },
  assigned: { label: 'Worker on the way', tone: 'brand' },
  in_progress: { label: 'Work in progress', tone: 'brand' },
  completed: { label: 'Awaiting payment', tone: 'marigold' },
  paid: { label: 'Paid · rate now', tone: 'success' },
  closed: { label: 'Done', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  disputed: { label: 'In review', tone: 'danger' },
};

export function TaskCard({ task }: { task: Task }) {
  const categories = useCategories();
  const category = categories.find((c) => c.slug === task.categorySlug);
  const s = STATUS_LABEL[task.status];
  return (
    <Card
      onPress={() => router.push(`/task/${task.id}`)}
      accessibilityLabel={`${task.title}, ${s.label}`}
    >
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <Text style={{ fontSize: 28, lineHeight: 34 }}>{categoryIcon(category)}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading" numberOfLines={1}>
            {task.title}
          </Text>
          <Text variant="small" tone="soft">
            {categoryName(categories, task.categorySlug)} · {dateTime(task.scheduledFor)}
          </Text>
          <Row style={{ marginTop: space.xs, justifyContent: 'space-between' }}>
            <Badge label={s.label} tone={s.tone} />
            <Text variant="bodyStrong">{rupees(task.budgetPaise)}</Text>
          </Row>
        </View>
      </Row>
    </Card>
  );
}
