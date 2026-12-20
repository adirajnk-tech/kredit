import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage } from '@/api';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  Loading,
  Row,
  Screen,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { relative, shortDate } from '@/lib/format';
import { STATUS_LABEL } from '@/lib/support';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ticket = useAsync(() => api.getTicket(id), [id], { pollMs: 5000 });
  const toast = useToast();
  const [reply, setReply] = useState('');

  if (ticket.loading && !ticket.data) return <Loading />;
  if (!ticket.data)
    return <ErrorBanner message={ticket.error ?? 'Not found'} onRetry={ticket.reload} />;
  const t = ticket.data;

  const send = async () => {
    try {
      await api.replyToTicket(t.id, reply.trim());
      setReply('');
      await ticket.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen>
      <Card>
        <Row gap={space.sm}>
          <Text variant="heading" style={{ flex: 1 }}>
            {t.subject}
          </Text>
          <Badge label={STATUS_LABEL[t.status].label} tone={STATUS_LABEL[t.status].tone} />
        </Row>
        <Text variant="small" tone="muted">
          Reference {t.reference} · we reply by {shortDate(t.dueAt)}
        </Text>
      </Card>
      {t.messages.map((m) => (
        <Card key={m.id} tone={m.fromKredit ? 'brand' : 'card'}>
          <Text variant="caption" tone={m.fromKredit ? 'brand' : 'soft'}>
            {m.fromKredit ? 'KREDIT TEAM' : 'YOU'} · {relative(m.createdAt)}
          </Text>
          <Text>{m.body}</Text>
        </Card>
      ))}
      {t.status !== 'resolved' ? (
        <View style={{ gap: space.sm }}>
          <Field label="Reply" value={reply} onChangeText={setReply} multiline maxLength={4000} />
          <Button title="Send reply" onPress={send} disabled={!reply.trim()} />
        </View>
      ) : (
        <Text tone="soft" center>
          This request is closed. Open a new one if you need more help.
        </Text>
      )}
    </Screen>
  );
}
