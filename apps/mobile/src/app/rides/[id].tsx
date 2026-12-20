import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, errorMessage, type RideDetail, type RideSettle } from '@/api';
import { ReportButton } from '@/components/ReportButton';
import { SosButton } from '@/components/SosButton';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { color, radius, space } from '@/design/tokens';
import { VEHICLE_LABEL } from '@/domain/rides';
import { callNumber, openUpi, shareOnWhatsapp, whatsappNumber } from '@/lib/contact';
import { dateTime, km, relative, rupees } from '@/lib/format';
import { BADGE_LABEL } from '@/lib/verification';
import { useAsync } from '@/state/use-async';

const BOOKING_LABEL = {
  requested: 'Waiting for the driver',
  accepted: 'Seat confirmed',
  declined: 'The driver could not take you',
  cancelled: 'Cancelled',
  completed: 'Ride done',
} as const;

function SettleOption({
  selected,
  onPress,
  icon,
  title,
  body,
}: {
  selected: boolean;
  onPress: () => void;
  icon: string;
  title: string;
  body: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={{
        flex: 1,
        minWidth: 150,
        padding: space.md,
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: selected ? color.brand : color.line,
        backgroundColor: selected ? color.brandSoft : color.card,
        gap: space.xs,
      }}
    >
      <Text style={{ fontSize: 26, lineHeight: 32 }}>{icon}</Text>
      <Text variant="bodyStrong">{title}</Text>
      <Text variant="small" tone="soft">
        {body}
      </Text>
    </Pressable>
  );
}

function Contact({ phone, name, text }: { phone: string; name: string; text: string }) {
  return (
    <Row gap={space.sm}>
      <View style={{ flex: 1 }}>
        <Button title={`Call ${name}`} icon="📞" size="sm" onPress={() => callNumber(phone)} />
      </View>
      <View style={{ flex: 1 }}>
        <Button
          title="WhatsApp"
          icon="💬"
          size="sm"
          variant="secondary"
          onPress={() => whatsappNumber(phone, text)}
        />
      </View>
    </Row>
  );
}

export default function RideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useAsync(() => api.getRide(id), [id], { pollMs: 4000 });
  const [settle, setSettle] = useState<RideSettle>('upi');
  const [error, setError] = useState<string | null>(null);
  const [thanks, setThanks] = useState<string | null>(null);

  if (detail.loading && !detail.data) return <Loading label="Loading ride" />;
  if (!detail.data) {
    return (
      <Screen>
        <ErrorBanner message={detail.error ?? 'Ride not found'} onRetry={detail.reload} />
      </Screen>
    );
  }
  const d: RideDetail = detail.data;
  const { ride } = d;
  const departed = new Date(ride.departAt).getTime() <= Date.now();
  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setError(null);
    try {
      await fn();
      if (done) setThanks(done);
      detail.reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const routeText = `${ride.from.label} → ${ride.to.label}, ${dateTime(ride.departAt)}`;
  const mine = d.myBooking;
  const live = mine && (mine.status === 'requested' || mine.status === 'accepted');

  return (
    <Screen refreshing={detail.refreshing} onRefresh={detail.refresh}>
      <Card>
        <Text variant="title">
          {ride.from.label} → {ride.to.label}
        </Text>
        <Text tone="soft" style={{ marginTop: space.xs }}>
          🕑 {dateTime(ride.departAt)} ({relative(ride.departAt)})
        </Text>
        <Text tone="soft">
          {VEHICLE_LABEL[ride.vehicle]} · {km(ride.distanceKm)} · {ride.seatsLeft} of {ride.seats}{' '}
          seats free
        </Text>
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Badge label={`🧑 ${ride.driver.displayName ?? 'Driver'}`} tone="brand" />
          {ride.driver.badges
            .filter((b) => b !== 'phone')
            .map((b) => (
              <Badge
                key={b}
                label={BADGE_LABEL[b as keyof typeof BADGE_LABEL] ?? b}
                tone="success"
              />
            ))}
        </Row>
        {ride.note ? (
          <Text variant="small" style={{ marginTop: space.sm }}>
            “{ride.note}”
          </Text>
        ) : null}
      </Card>

      <Card tone="brand">
        <Text variant="heading">Fuel cost split</Text>
        <KeyValue label="Total fuel for the trip" value={rupees(ride.fuel.totalPaise)} />
        <KeyValue label="Each person, if 1 rider" value={rupees(ride.fuel.sharePaiseIfOne)} />
        <KeyValue label="Each person, if full" value={rupees(ride.fuel.sharePaiseIfFull)} />
        <Text variant="small" tone="soft">
          Worked out from distance, mileage ({ride.fuel.mileageKmpl} km/l) and petrol at{' '}
          {rupees(ride.fuel.pricePerLitrePaise)}/l. The final share is fixed when you arrive.
        </Text>
      </Card>

      {thanks ? (
        <Card tone="marigold">
          <Text variant="bodyStrong">{thanks}</Text>
        </Card>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

      {d.viewerRole !== 'driver' && (!mine || !live) && mine?.status !== 'completed' ? (
        ride.status === 'open' ? (
          <>
            <SectionTitle title="How do you want to settle?" />
            <Row wrap gap={space.sm}>
              <SettleOption
                selected={settle === 'upi'}
                onPress={() => setSettle('upi')}
                icon="💸"
                title="Split fuel by UPI"
                body={`About ${rupees(ride.fuel.sharePaiseIfFull)}–${rupees(ride.fuel.sharePaiseIfOne)}, paid to the driver after the ride.`}
              />
              <SettleOption
                selected={settle === 'karma'}
                onPress={() => setSettle('karma')}
                icon="✨"
                title="Karma ride"
                body="Ride free. The driver earns a little Karma for helping you."
              />
            </Row>
            <Button
              title="Ask for a seat"
              icon="🙋"
              onPress={() => act(() => api.requestSeat(ride.id, settle))}
            />
            {mine ? (
              <Text variant="small" tone="muted" center>
                {BOOKING_LABEL[mine.status]}
              </Text>
            ) : null}
          </>
        ) : (
          <Card>
            <Text tone="soft">This ride is not taking new riders.</Text>
          </Card>
        )
      ) : null}

      {d.viewerRole === 'rider' && mine && (live || mine.status === 'completed') ? (
        <Card style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">My seat</Text>
            <Badge
              label={BOOKING_LABEL[mine.status]}
              tone={mine.status === 'requested' ? 'info' : 'success'}
            />
          </Row>
          <Text variant="small" tone="soft">
            {mine.settle === 'upi' ? '💸 Splitting fuel by UPI' : '✨ Karma ride (free)'}
          </Text>
          {mine.status === 'accepted' && d.driverPhone ? (
            <Contact
              phone={d.driverPhone}
              name={ride.driver.displayName?.split(' ')[0] ?? 'driver'}
              text={`Hi, I have a seat on your KREDIT ride ${routeText}.`}
            />
          ) : null}
          {mine.status === 'accepted' && departed ? (
            <Button
              title="I arrived safely"
              icon="✅"
              onPress={() =>
                act(
                  () => api.confirmArrival(ride.id),
                  mine.settle === 'karma'
                    ? 'Thanks for riding! The driver earned Karma for helping you.'
                    : 'Thanks for riding! Pay your fuel share below.',
                )
              }
            />
          ) : null}
          {mine.status === 'accepted' && !departed ? (
            <Text variant="small" tone="muted">
              Be at {ride.from.label} on time. After the ride, tap “I arrived safely”.
            </Text>
          ) : null}
          {mine.status === 'completed' && mine.settle === 'upi' && mine.sharePaise ? (
            d.payTo ? (
              <Button
                title={`Pay ${rupees(mine.sharePaise)} by UPI`}
                icon="💸"
                variant="marigold"
                onPress={() => openUpi(d.payTo!.upiLink)}
              />
            ) : (
              <Text>Your share is {rupees(mine.sharePaise)}. Pay the driver by UPI or cash.</Text>
            )
          ) : null}
          {live ? (
            <Button
              title="Cancel my seat"
              variant="ghost"
              size="sm"
              onPress={() => act(() => api.cancelSeat(ride.id, mine.id))}
            />
          ) : null}
        </Card>
      ) : null}

      {d.viewerRole === 'driver' ? (
        <>
          <SectionTitle title="Riders" />
          {(d.riders ?? []).length === 0 ? (
            <Card>
              <Text tone="soft">
                No requests yet. Share your ride so people on your route see it.
              </Text>
            </Card>
          ) : null}
          {(d.riders ?? []).map((b) => (
            <Card key={b.id} style={{ gap: space.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="heading">{b.rider.displayName ?? 'Rider'}</Text>
                <Badge
                  label={BOOKING_LABEL[b.status]}
                  tone={b.status === 'requested' ? 'info' : 'neutral'}
                />
              </Row>
              <Text variant="small" tone="soft">
                {b.settle === 'upi'
                  ? `💸 Will split fuel${b.sharePaise ? `: ${rupees(b.sharePaise)}` : ''}`
                  : '✨ Karma ride: you earn Karma for helping'}
              </Text>
              {b.status === 'requested' ? (
                <Row gap={space.sm}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Accept"
                      size="sm"
                      onPress={() => act(() => api.respondToSeat(ride.id, b.id, true))}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Decline"
                      size="sm"
                      variant="secondary"
                      onPress={() => act(() => api.respondToSeat(ride.id, b.id, false))}
                    />
                  </View>
                </Row>
              ) : null}
              {b.status === 'accepted' && b.rider.phone ? (
                <Contact
                  phone={b.rider.phone}
                  name={b.rider.displayName?.split(' ')[0] ?? 'rider'}
                  text={`Hi, this is your KREDIT ride ${routeText}.`}
                />
              ) : null}
            </Card>
          ))}
          <Button
            title="Share on WhatsApp"
            icon="📣"
            variant="secondary"
            onPress={() =>
              shareOnWhatsapp(
                `I'm driving ${routeText} and have ${ride.seatsLeft} seat(s). Share the fuel or ride free on KREDIT.`,
              )
            }
          />
          {ride.status === 'open' || ride.status === 'full' ? (
            <Button
              title="Cancel this ride"
              variant="danger"
              onPress={() =>
                act(() => api.cancelRide(ride.id), 'Ride cancelled. Riders were told.')
              }
            />
          ) : null}
        </>
      ) : null}

      {(d.viewerRole === 'driver' || mine?.status === 'accepted') &&
      (ride.status === 'open' || ride.status === 'full') ? (
        <SosButton compact />
      ) : null}

      {d.viewerRole !== 'driver' ? (
        <ReportButton targetType="ride" targetId={ride.id} what="this ride" />
      ) : null}

      <Text variant="small" tone="muted" center>
        Share your live location with family on long trips. KREDIT never asks for advance payment.
      </Text>
      <Button title="Back to rides" variant="ghost" onPress={() => router.replace('/rides')} />
    </Screen>
  );
}
