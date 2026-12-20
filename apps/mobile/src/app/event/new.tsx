import { router } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage } from '@/api';
import { Button, Chip, Field, Row, Screen, Text } from '@/design/components';
import { currentLocation, PANAJI } from '@/lib/location';
import { useMe } from '@/state/session';
import { useToast } from '@/state/toast';

const STARTS = [
  { label: 'Tomorrow 7 am', days: 1, hour: 7 },
  { label: 'Saturday 8 am', days: (6 - new Date().getDay() + 7) % 7 || 7, hour: 8 },
  { label: 'Sunday 7 am', days: (7 - new Date().getDay()) % 7 || 7, hour: 7 },
];

/** A wall-clock hour in India (UTC+05:30), some days from today. */
const istDate = (daysAhead: number, hourIst: number) => {
  const now = new Date();
  const utcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + daysAhead,
  );
  return new Date(utcMidnight + hourIst * 3_600_000 - 330 * 60_000);
};

export default function NewEvent() {
  const me = useMe();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [start, setStart] = useState(0);
  const [hours, setHours] = useState(3);
  const [capacity, setCapacity] = useState('30');
  const [karma, setKarma] = useState(10);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setError(null);
    if (title.trim().length < 3) return setError('Give the event a name');
    const cap = Number(capacity);
    if (!cap || cap < 1 || cap > 500) return setError('Capacity must be 1 to 500');
    try {
      const s = STARTS[start]!;
      const startsAt = istDate(s.days, s.hour);
      const endsAt = new Date(startsAt.getTime() + hours * 3_600_000);
      const here = (await currentLocation()) ?? me.user.home ?? PANAJI;
      const event = await api.createEvent({
        title: title.trim(),
        description: description.trim() || null,
        addressText: address.trim() || null,
        location: { lat: here.lat, lng: here.lng },
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        capacity: cap,
        karmaPerPerson: karma,
      });
      toast('Event created');
      router.replace(`/event/${event.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen footer={<Button title="Create event" onPress={create} />}>
      <Field
        label="Event name"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Miramar beach clean-up"
        maxLength={120}
      />
      <Field
        label="Details"
        value={description}
        onChangeText={setDescription}
        placeholder="What to bring, where to meet"
        multiline
      />
      <Field
        label="Meeting point"
        value={address}
        onChangeText={setAddress}
        placeholder="e.g. Lifeguard tower, Miramar"
        hint="The event pin is your current location."
      />
      <Text variant="caption" tone="soft">
        WHEN
      </Text>
      <Row wrap>
        {STARTS.map((s, i) => (
          <Chip key={s.label} label={s.label} selected={start === i} onPress={() => setStart(i)} />
        ))}
      </Row>
      <Text variant="caption" tone="soft">
        HOW LONG
      </Text>
      <Row wrap>
        {[1, 2, 3, 4, 6].map((h) => (
          <Chip key={h} label={`${h} h`} selected={hours === h} onPress={() => setHours(h)} />
        ))}
      </Row>
      <Field
        label="Capacity"
        value={capacity}
        onChangeText={(t) => setCapacity(t.replace(/\D/g, '').slice(0, 3))}
        keyboardType="number-pad"
      />
      <Text variant="caption" tone="soft">
        KARMA PER PERSON
      </Text>
      <Row wrap>
        {[5, 10, 15, 20].map((k) => (
          <Chip key={k} label={`+${k}`} selected={karma === k} onPress={() => setKarma(k)} />
        ))}
      </Row>
      <Text variant="small" tone="muted">
        Each person can earn at most 50 event Karma in 30 days, so events add to paid work but never
        replace it.
      </Text>
      {error ? <Text tone="danger">{error}</Text> : null}
    </Screen>
  );
}
