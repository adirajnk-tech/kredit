import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, type TicketKind } from '@/api';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { shortDate } from '@/lib/format';
import { KINDS, STATUS_LABEL } from '@/lib/support';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

/** Help, complaints and data requests, with a reference number and a reply-by date. */
export default function SupportScreen() {
  const params = useLocalSearchParams<{ kind?: TicketKind }>();
  const tickets = useAsync(() => api.listTickets(), []);
  const toast = useToast();
  const [kind, setKind] = useState<TicketKind | null>(params.kind ?? null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const send = async () => {
    if (!kind) return;
    try {
      const t = await api.openTicket(kind, subject.trim(), body.trim());
      toast(`Sent. Your reference is ${t.reference}`, 'success');
      setKind(null);
      setSubject('');
      setBody('');
      await tickets.reload();
      router.push(`/support/${t.id}`);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen refreshing={tickets.refreshing} onRefresh={tickets.refresh}>
      <SectionTitle title="New request" />
      <Card>
        <Row wrap>
          {KINDS.map((k) => (
            <Chip
              key={k.kind}
              label={k.label}
              selected={kind === k.kind}
              onPress={() => setKind(k.kind)}
            />
          ))}
        </Row>
        {kind ? (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <Text variant="small" tone="soft">
              {KINDS.find((k) => k.kind === kind)?.hint}
            </Text>
            <Field label="Short title" value={subject} onChangeText={setSubject} maxLength={120} />
            <Field
              label="Tell us what happened"
              value={body}
              onChangeText={setBody}
              multiline
              maxLength={4000}
            />
            <Button
              title="Send"
              onPress={send}
              disabled={subject.trim().length < 3 || body.trim().length < 5}
            />
          </View>
        ) : (
          <Text variant="small" tone="soft" style={{ marginTop: space.sm }}>
            Pick what this is about. In danger right now? Call 112.
          </Text>
        )}
      </Card>

      <SectionTitle title="My requests" />
      {tickets.data?.length ? (
        tickets.data.map((t) => (
          <Card
            key={t.id}
            onPress={() => router.push(`/support/${t.id}`)}
            accessibilityLabel={t.subject}
          >
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t.subject}</Text>
                <Text variant="small" tone="muted">
                  {t.reference} · reply by {shortDate(t.dueAt)}
                </Text>
              </View>
              <Badge label={STATUS_LABEL[t.status].label} tone={STATUS_LABEL[t.status].tone} />
            </Row>
          </Card>
        ))
      ) : (
        <EmptyState
          icon="💬"
          title="No requests yet"
          body="Anything you send shows up here with our replies."
        />
      )}
    </Screen>
  );
}
