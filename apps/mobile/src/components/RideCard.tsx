import { router } from 'expo-router';
import { View } from 'react-native';
import type { Ride } from '@/api';
import { Badge, Card, Row, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { VEHICLE_LABEL } from '@/domain/rides';
import { dateTime, km, rupees } from '@/lib/format';
import { BADGE_LABEL } from '@/lib/verification';

const STATUS: Record<
  Ride['status'],
  { label: string; tone: 'success' | 'info' | 'neutral' | 'danger' }
> = {
  open: { label: 'Seats open', tone: 'success' },
  full: { label: 'Full', tone: 'info' },
  completed: { label: 'Done', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export function RideCard({ ride, tag }: { ride: Ride; tag?: string }) {
  const s = STATUS[ride.status];
  return (
    <Card
      onPress={() => router.push(`/rides/${ride.id}`)}
      accessibilityLabel={`Ride from ${ride.from.label} to ${ride.to.label}`}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={s.label} tone={s.tone} />
        {tag ? <Badge label={tag} tone="brand" /> : null}
      </Row>
      <Text variant="heading" style={{ marginTop: space.sm }}>
        {ride.from.label} → {ride.to.label}
      </Text>
      <Text variant="small" tone="soft">
        🕑 {dateTime(ride.departAt)} · {VEHICLE_LABEL[ride.vehicle]} · {km(ride.distanceKm)}
      </Text>
      <Row style={{ marginTop: space.sm, justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text variant="small">
            {ride.driver.displayName ?? 'Driver'}
            {ride.driver.badges.includes('selfie') ? ` · ${BADGE_LABEL.selfie}` : ''}
          </Text>
          <Text variant="small" tone="muted">
            {ride.seatsLeft} of {ride.seats} seat{ride.seats === 1 ? '' : 's'} free
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text variant="heading" tone="brand">
            {rupees(ride.fuel.sharePaiseIfFull)}–{rupees(ride.fuel.sharePaiseIfOne)}
          </Text>
          <Text variant="caption" tone="muted">
            FUEL SHARE, OR FREE FOR KARMA
          </Text>
        </View>
      </Row>
    </Card>
  );
}
