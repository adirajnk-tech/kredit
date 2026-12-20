import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage } from '@/api';
import { ruleExplain, ruleTitle } from '@/components/ruleText';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  Loading,
  Row,
  Screen,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { relative } from '@/lib/format';
import { useMe } from '@/state/session';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

const SEVERITY_TONE = { low: 'neutral', medium: 'warning', high: 'danger' } as const;

export default function Admin() {
  const me = useMe();
  const toast = useToast();
  const [tab, setTab] = useState<'flags' | 'disputes'>('flags');
  const flags = useAsync(() => api.listFlags(), []);
  const disputes = useAsync(() => api.listDisputes(), []);
  if (!me.user.roles.includes('admin')) {
    return (
      <Screen>
        <EmptyState
          icon="🔒"
          title="Admins only"
          body="This area is for the KREDIT trust and safety team."
        />
      </Screen>
    );
  }
  const review = async (id: string, status: 'dismissed' | 'actioned') => {
    try {
      await api.reviewFlag(id, status);
      toast(status === 'dismissed' ? 'Flag dismissed' : 'Flag actioned');
      flags.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const sorted = [...(flags.data ?? [])].sort(
    (a, b) =>
      ({ high: 0, medium: 1, low: 2 })[a.severity] - { high: 0, medium: 1, low: 2 }[b.severity],
  );
  return (
    <Screen
      refreshing={flags.refreshing}
      onRefresh={() => {
        flags.refresh();
        disputes.reload();
      }}
    >
      <Row>
        <Chip
          label={`Fraud flags (${flags.data?.length ?? 0})`}
          selected={tab === 'flags'}
          onPress={() => setTab('flags')}
        />
        <Chip
          label={`Disputes (${disputes.data?.length ?? 0})`}
          selected={tab === 'disputes'}
          onPress={() => setTab('disputes')}
        />
      </Row>
      {tab === 'flags' ? (
        <>
          <Card tone="info">
            <Text variant="small">
              Each flag names its rule and the record that caused it. Risk score: low 1, medium 3,
              high 6. Watch at 3 (ranked lower), hold at 6 (Karma frozen, hidden from matching)
              until you review.
            </Text>
          </Card>
          {flags.error ? <ErrorBanner message={flags.error} onRetry={flags.reload} /> : null}
          {flags.loading && !flags.data ? <Loading /> : null}
          {flags.data && sorted.length === 0 ? (
            <EmptyState icon="✅" title="Queue is clear" body="No open fraud flags." />
          ) : null}
          {sorted.map((f) => (
            <Card key={f.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Badge label={f.severity.toUpperCase()} tone={SEVERITY_TONE[f.severity]} />
                <Text variant="small" tone="muted">
                  {relative(f.createdAt)}
                </Text>
              </Row>
              <Text variant="heading" style={{ marginTop: space.sm }}>
                {ruleTitle(f)}
              </Text>
              <Text tone="soft">{ruleExplain(f)}</Text>
              <Text variant="small" tone="muted">
                User {f.userId}
              </Text>
              <Row style={{ marginTop: space.md }} wrap>
                <View style={{ flexGrow: 1 }}>
                  <Button
                    title="Open user risk"
                    size="sm"
                    variant="secondary"
                    onPress={() => router.push(`/admin/user?id=${f.userId}`)}
                  />
                </View>
                <Button
                  title="Dismiss"
                  size="sm"
                  variant="ghost"
                  onPress={() => review(f.id, 'dismissed')}
                />
                <Button
                  title="Action"
                  size="sm"
                  variant="danger"
                  onPress={() => review(f.id, 'actioned')}
                />
              </Row>
            </Card>
          ))}
        </>
      ) : (
        <>
          {disputes.data && disputes.data.length === 0 ? (
            <EmptyState icon="⚖️" title="No open disputes" body="Nothing to resolve." />
          ) : null}
          {(disputes.data ?? []).map((d) => (
            <Card key={d.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Badge label={d.kind.replace(/_/g, ' ')} tone="danger" />
                <Text variant="small" tone="muted">
                  {relative(d.createdAt)}
                </Text>
              </Row>
              <Text style={{ marginTop: space.sm }}>{d.description}</Text>
              <Text variant="small" tone="muted">
                Task {d.taskId} · raised by {d.raisedBy}
              </Text>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
