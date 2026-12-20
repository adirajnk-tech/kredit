import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { api, type EventDetail, errorMessage, isDemo } from '@/api';
import { QrCode } from '@/components/QrCode';
import { QrScanner } from '@/components/QrScanner';
import {
  Badge,
  Button,
  Card,
  Chip,
  Divider,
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
import { dateTime, relative } from '@/lib/format';
import { currentLocation } from '@/lib/location';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

function LeaderPanel({ detail, reload }: { detail: EventDetail; reload: () => void }) {
  const toast = useToast();
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const codes = useAsync(() => api.getEventCodes(detail.event.id), [detail.event.id], {
    pollMs: 15_000,
  });
  const [seconds, setSeconds] = useState(60);
  useEffect(() => {
    const t = setInterval(() => setSeconds(60 - (Math.floor(Date.now() / 1000) % 60)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (seconds === 60) codes.reload();
  }, [seconds, codes.reload]);
  const complete = async () => {
    try {
      const res = await api.completeEvent(detail.event.id, []);
      toast(`Event closed. Karma awarded to ${res.awarded} of ${res.attendees} people.`);
      reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const code = direction === 'in' ? codes.data?.checkIn : codes.data?.checkOut;
  const checkedIn = (detail.attendance ?? []).filter((a) => a.checkedInAt).length;
  return (
    <>
      <Card style={{ alignItems: 'center', gap: space.sm }}>
        <Row>
          <Chip
            label="Check-in code"
            selected={direction === 'in'}
            onPress={() => setDirection('in')}
          />
          <Chip
            label="Check-out code"
            selected={direction === 'out'}
            onPress={() => setDirection('out')}
          />
        </Row>
        {code ? <QrCode value={code} size={240} /> : <Loading />}
        <Text variant="heading" style={{ letterSpacing: 4 }}>
          {code}
        </Text>
        <Badge label={`New code in ${seconds}s`} tone="warning" />
        <Text variant="small" tone="soft" center>
          The code changes every minute, so a photo sent to a friend stops working. People must also
          be within 200 m.
        </Text>
      </Card>
      <SectionTitle title={`People (${detail.attendees} joined, ${checkedIn} checked in)`} />
      <Card>
        {(detail.attendance ?? []).length === 0 ? (
          <Text tone="soft">Nobody has joined yet.</Text>
        ) : null}
        {(detail.attendance ?? []).map((a, i) => (
          <Row
            key={a.userId}
            style={{
              justifyContent: 'space-between',
              paddingVertical: space.xs,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: '#eee',
            }}
          >
            <Text>
              {a.userId.startsWith('v-') ? a.userId.slice(2) : `Member ${a.userId.slice(0, 6)}`}
            </Text>
            <Badge
              label={
                a.checkedOutAt
                  ? 'Checked out'
                  : a.checkedInAt
                    ? `In · ${a.checkInDistanceM ?? '?'} m`
                    : 'Not here yet'
              }
              tone={a.checkedOutAt ? 'success' : a.checkedInAt ? 'brand' : 'neutral'}
            />
          </Row>
        ))}
      </Card>
      {detail.event.status === 'scheduled' ? (
        <Button title="Close event and award Karma" onPress={complete} />
      ) : null}
    </>
  );
}

function AttendeePanel({ detail, reload }: { detail: EventDetail; reload: () => void }) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const a = detail.myAttendance;
  const e = detail.event;
  const join = async () => {
    try {
      await api.joinEvent(e.id);
      toast('You joined. See you there!');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const leave = async () => {
    try {
      await api.leaveEvent(e.id);
      toast('You left the event', 'info');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  const submit = async (value: string, direction: 'in' | 'out') => {
    setError(null);
    try {
      // In demo mode the phone is assumed to be at the event; on a real phone GPS is required.
      const here = isDemo ? { lat: e.lat, lng: e.lng, accuracyM: 15 } : await currentLocation();
      if (!here)
        return setError('Turn on location to check in. We only check you are within 200 m.');
      await api.checkIn(e.id, value.trim().toUpperCase(), here, direction);
      toast(direction === 'in' ? 'Checked in ✅' : 'Checked out. Thank you for helping!');
      setCode('');
      setScan(false);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  if (e.status !== 'scheduled') {
    return (
      <Card tone="brand">
        <Text variant="heading">
          {e.status === 'completed' ? 'This event is over' : 'This event was cancelled'}
        </Text>
        {a?.checkedInAt ? (
          <Text tone="soft">Thanks for taking part. Any Karma earned is on your Karma tab.</Text>
        ) : null}
      </Card>
    );
  }
  if (!a) {
    return detail.spotsLeft > 0 ? (
      <Button title={`Join · ${detail.spotsLeft} spots left`} onPress={join} />
    ) : (
      <Card tone="warning">
        <Text>This event is full.</Text>
      </Card>
    );
  }
  const direction: 'in' | 'out' = a.checkedInAt ? 'out' : 'in';
  if (a.checkedOutAt) {
    return (
      <Card tone="brand">
        <Text variant="heading">✅ You checked in and out</Text>
        <Text tone="soft">Karma is added when the leader closes the event.</Text>
      </Card>
    );
  }
  return (
    <Card>
      <Text variant="heading">
        {direction === 'in' ? 'Arrived? Check in' : 'Leaving? Check out'}
      </Text>
      <Text variant="small" tone="soft">
        Scan the QR code on the leader’s phone
        {Platform.OS === 'web' ? ' or type the code under it' : ''}.
      </Text>
      <View style={{ marginTop: space.md, gap: space.md }}>
        {scan && Platform.OS !== 'web' ? <QrScanner onCode={(c) => submit(c, direction)} /> : null}
        {Platform.OS !== 'web' ? (
          <Button
            title={scan ? 'Stop scanning' : '📷 Scan QR code'}
            variant="secondary"
            onPress={() => setScan(!scan)}
          />
        ) : null}
        <Field
          label="Or type the code"
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters"
          maxLength={20}
          error={error}
          hint={isDemo ? 'Demo: type any 6+ letters, e.g. KARMA1' : undefined}
        />
        <Button
          title={direction === 'in' ? 'Check in' : 'Check out'}
          onPress={() => submit(code, direction)}
          disabled={code.trim().length < 6}
        />
        {!a.checkedInAt ? <Button title="Leave event" variant="ghost" onPress={leave} /> : null}
      </View>
    </Card>
  );
}

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useAsync(() => api.getEvent(id), [id], { pollMs: 5000 });
  if (detail.loading && !detail.data) return <Loading />;
  if (!detail.data)
    return (
      <Screen>
        <ErrorBanner message={detail.error ?? 'Not found'} onRetry={detail.reload} />
      </Screen>
    );
  const d = detail.data;
  const e = d.event;
  return (
    <Screen refreshing={detail.refreshing} onRefresh={detail.refresh}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Badge label={relative(e.startsAt)} tone="info" />
          <Badge label={`+${e.karmaPerPerson} Karma`} tone="marigold" />
        </Row>
        <Text variant="title" style={{ marginTop: space.sm }}>
          {e.title}
        </Text>
        {e.description ? <Text tone="soft">{e.description}</Text> : null}
        <Divider />
        <KeyValue label="Starts" value={dateTime(e.startsAt)} />
        <KeyValue label="Ends" value={dateTime(e.endsAt)} />
        {e.addressText ? <KeyValue label="Where" value={e.addressText} /> : null}
        <KeyValue label="Spots" value={`${d.attendees} / ${e.capacity}`} />
      </Card>
      {d.isLeader ? (
        <LeaderPanel detail={d} reload={detail.reload} />
      ) : (
        <AttendeePanel detail={d} reload={detail.reload} />
      )}
      <Button title="Back to events" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
