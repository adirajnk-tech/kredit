import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage } from '@/api';
import { ruleExplain, ruleTitle } from '@/components/ruleText';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { relative } from '@/lib/format';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

const TIER = {
  clear: ['Clear', 'success'],
  watch: ['Watch', 'warning'],
  hold: ['Hold', 'danger'],
} as const;

export default function UserRiskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const risk = useAsync(() => api.getUserRisk(id), [id]);
  const [reason, setReason] = useState('');
  if (risk.loading && !risk.data) return <Loading />;
  if (!risk.data)
    return (
      <Screen>
        <ErrorBanner message={risk.error ?? 'Not found'} onRetry={risk.reload} />
      </Screen>
    );
  const r = risk.data;
  const setFrozen = async (frozen: boolean) => {
    if (reason.trim().length < 3) return toast('Write a short reason for the audit log', 'error');
    try {
      await api.setKarmaFrozen(id, frozen, reason.trim());
      toast(frozen ? 'Karma frozen' : 'Karma unfrozen');
      setReason('');
      risk.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const [label, tone] = TIER[r.tier];
  return (
    <Screen>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="heading">User {r.userId}</Text>
          <Badge label={label} tone={tone} />
        </Row>
        <KeyValue label="Risk score" value={String(r.score)} />
        <KeyValue label="Karma" value={r.karmaFrozen ? 'Frozen' : 'Active'} />
        <KeyValue label="Account" value={r.status} />
      </Card>
      <SectionTitle title="Flags" />
      {r.flags.length === 0 ? <Text tone="muted">No flags.</Text> : null}
      {r.flags.map((f) => (
        <Card key={f.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">{ruleTitle(f)}</Text>
            <Badge
              label={`${f.severity} · ${f.status}`}
              tone={f.status === 'open' ? 'warning' : 'neutral'}
            />
          </Row>
          <Text tone="soft" variant="small">
            {ruleExplain(f)} · {relative(f.createdAt)}
          </Text>
        </Card>
      ))}
      <SectionTitle title="Decision" />
      <Card>
        <Field
          label="Reason (saved to audit log)"
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. GPS glitch confirmed by phone call"
        />
        <Row style={{ marginTop: space.md }}>
          <Button title="Unfreeze" variant="secondary" onPress={() => setFrozen(false)} />
          <Button title="Freeze Karma" variant="danger" onPress={() => setFrozen(true)} />
        </Row>
      </Card>
    </Screen>
  );
}
