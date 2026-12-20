import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '@/api';
import { TaskCard } from '@/components/TaskCard';
import { Button, Chip, EmptyState, ErrorBanner, Loading, Row, Screen } from '@/design/components';
import { useSession } from '@/state/session';
import { useAsync } from '@/state/use-async';

const FILTERS = [
  {
    key: 'active',
    label: 'Active',
    statuses: ['open', 'offered', 'assigned', 'in_progress', 'completed', 'paid', 'disputed'],
  },
  { key: 'done', label: 'Done', statuses: ['closed'] },
  { key: 'cancelled', label: 'Cancelled', statuses: ['cancelled'] },
] as const;

export default function Jobs() {
  const { mode, setMode } = useSession();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('active');
  const as = mode === 'hire' ? 'customer' : 'worker';
  const tasks = useAsync(() => api.listTasks(as), [as], { pollMs: 5000 });
  const statuses: readonly string[] = FILTERS.find((f) => f.key === filter)!.statuses;
  const list = (tasks.data ?? []).filter((t) => statuses.includes(t.status));
  return (
    <Screen refreshing={tasks.refreshing} onRefresh={tasks.refresh}>
      <Row wrap>
        <Chip label="🏠 Jobs I posted" selected={mode === 'hire'} onPress={() => setMode('hire')} />
        <Chip label="🧰 Jobs I did" selected={mode === 'work'} onPress={() => setMode('work')} />
      </Row>
      <Row wrap>
        {FILTERS.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            selected={filter === f.key}
            onPress={() => setFilter(f.key)}
          />
        ))}
      </Row>
      {tasks.error ? <ErrorBanner message={tasks.error} onRetry={tasks.reload} /> : null}
      {tasks.loading && !tasks.data ? <Loading /> : null}
      {tasks.data && list.length === 0 ? (
        <EmptyState
          icon={mode === 'hire' ? '🧾' : '🧰'}
          title="Nothing here yet"
          body={mode === 'hire' ? 'Jobs you post appear here.' : 'Jobs you accept appear here.'}
          action={
            mode === 'hire' ? (
              <Button title="Post a job" onPress={() => router.push('/task/new')} />
            ) : undefined
          }
        />
      ) : null}
      {list.map((t) => (
        <TaskCard key={t.id} task={t} />
      ))}
    </Screen>
  );
}
