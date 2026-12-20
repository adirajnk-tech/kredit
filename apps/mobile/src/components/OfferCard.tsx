import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, errorMessage, type WorkerOffer } from '@/api';
import { Badge, Button, Card, Row, Stars, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { categoryIcon, useCategories } from '@/lib/categories';
import { dateTime, relative, rupees } from '@/lib/format';
import { speak } from '@/lib/speech';
import { useToast } from '@/state/toast';

/** A job offer for a worker: the customer's reputation is shown before accepting. */
export function OfferCard({
  item,
  onDone,
}: {
  item: WorkerOffer;
  onDone: (accepted: boolean, taskId: string) => void;
}) {
  const categories = useCategories();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const respond = async (accept: boolean) => {
    setError(null);
    try {
      await api.respondToOffer(item.offer.id, accept);
      toast(
        accept ? 'Job accepted. The customer has been told.' : 'Offer declined',
        accept ? 'success' : 'info',
      );
      onDone(accept, item.task.id);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const c = categories.find((x) => x.slug === item.task.categorySlug);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={`Expires ${relative(item.offer.expiresAt)}`} tone="warning" />
        <Row gap={space.sm}>
          <Pressable
            onPress={() =>
              speak(
                `New job: ${item.task.title}. ${rupees(item.task.budgetPaise)}. ${dateTime(item.task.scheduledFor)}. Customer rating ${item.customer.rating.toFixed(1)} stars.`,
              )
            }
            accessibilityRole="button"
            accessibilityLabel="Read this offer aloud"
            hitSlop={8}
          >
            <Text style={{ fontSize: 22 }}>🔊</Text>
          </Pressable>
          <Text variant="title" tone="brand">
            {rupees(item.task.budgetPaise)}
          </Text>
        </Row>
      </Row>
      <Row gap={space.md} style={{ marginTop: space.sm, alignItems: 'flex-start' }}>
        <Text style={{ fontSize: 28, lineHeight: 34 }}>{categoryIcon(c)}</Text>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{item.task.title}</Text>
          {item.task.description ? (
            <Text tone="soft" numberOfLines={2}>
              {item.task.description}
            </Text>
          ) : null}
          <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
            🕑 {dateTime(item.task.scheduledFor)} · 📍 exact address after you accept
          </Text>
        </View>
      </Row>
      <Card tone="info" style={{ marginTop: space.md, padding: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="bodyStrong">{item.customer.displayName ?? 'Customer'}</Text>
          <Row gap={space.xs}>
            <Stars value={item.customer.rating} size={14} />
            <Text variant="small" tone="soft">
              {item.customer.rating.toFixed(1)} · {item.customer.ratingsCount} ratings
            </Text>
          </Row>
        </Row>
      </Card>
      {error ? (
        <Text tone="danger" style={{ marginTop: space.sm }}>
          {error}
        </Text>
      ) : null}
      <Row style={{ marginTop: space.md }}>
        <View style={{ flex: 1 }}>
          <Button title="Decline" variant="secondary" onPress={() => respond(false)} />
        </View>
        <View style={{ flex: 2 }}>
          <Button title="Accept job" onPress={() => respond(true)} />
        </View>
      </Row>
    </Card>
  );
}
