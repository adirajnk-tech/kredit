import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, errorMessage, type NamedPoint, type Vehicle } from '@/api';
import { SpotPicker } from '@/components/SpotPicker';
import {
  Button,
  Card,
  Chip,
  ErrorBanner,
  Field,
  KeyValue,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import {
  clamp,
  fuelCostPaise,
  RIDE_RULES,
  sharePerRiderPaise,
  tripDistanceKm,
  VEHICLE_LABEL,
} from '@/domain/rides';
import { km, rupees } from '@/lib/format';

const WHEN = [
  { label: 'In 30 min', at: () => new Date(Date.now() + 30 * 60_000) },
  { label: 'In 1 hour', at: () => new Date(Date.now() + 60 * 60_000) },
  { label: 'In 2 hours', at: () => new Date(Date.now() + 2 * 60 * 60_000) },
  { label: 'Tomorrow 8 AM', at: () => tomorrowAt(8) },
  { label: 'Tomorrow 9 AM', at: () => tomorrowAt(9) },
  { label: 'Tomorrow 6 PM', at: () => tomorrowAt(18) },
];

function tomorrowAt(hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Offer the empty seats in a trip you are making anyway. The app works out the fuel share. */
export default function NewRide() {
  const [vehicle, setVehicle] = useState<Vehicle>('car');
  const [from, setFrom] = useState<NamedPoint | null>(null);
  const [to, setTo] = useState<NamedPoint | null>(null);
  const [when, setWhen] = useState(0);
  const [seats, setSeats] = useState(3);
  const [mileage, setMileage] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [promise, setPromise] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSeats = RIDE_RULES.maxSeats[vehicle];
  const seatCount = Math.min(seats, maxSeats);
  const mileageKmpl = clamp(
    Number(mileage) || RIDE_RULES.defaultMileageKmpl[vehicle],
    RIDE_RULES.mileageRange[vehicle],
  );
  const pricePaise = clamp(
    Math.round((Number(price) || RIDE_RULES.defaultFuelPricePaise / 100) * 100),
    RIDE_RULES.fuelPriceRange,
  );
  const preview = useMemo(() => {
    if (!from || !to) return null;
    const distanceKm = tripDistanceKm(from, to);
    const total = fuelCostPaise(distanceKm, mileageKmpl, pricePaise);
    return {
      distanceKm,
      litres: Math.round((distanceKm / mileageKmpl) * 10) / 10,
      total,
      one: sharePerRiderPaise(total, 1),
      full: sharePerRiderPaise(total, seatCount),
    };
  }, [from, to, mileageKmpl, pricePaise, seatCount]);

  const submit = async () => {
    if (!from || !to) return;
    setError(null);
    try {
      const ride = await api.offerRide({
        vehicle,
        from,
        to,
        departAt: WHEN[when]!.at().toISOString(),
        seats: seatCount,
        mileageKmpl,
        fuelPricePaise: pricePaise,
        note: note.trim() || null,
      });
      router.replace(`/rides/${ride.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen>
      <SectionTitle title="Your vehicle" />
      <Row wrap gap={space.xs}>
        {(Object.keys(VEHICLE_LABEL) as Vehicle[]).map((v) => (
          <Chip
            key={v}
            label={VEHICLE_LABEL[v]}
            selected={vehicle === v}
            onPress={() => {
              setVehicle(v);
              setSeats(Math.min(seats, RIDE_RULES.maxSeats[v]));
            }}
          />
        ))}
      </Row>

      <SectionTitle title="Route" />
      <Card style={{ gap: space.md }}>
        <SpotPicker label="Starting from" value={from} onChange={setFrom} />
        <SpotPicker label="Going to" value={to} onChange={setTo} allowHere={false} />
      </Card>

      <SectionTitle title="When and how many" />
      <Row wrap gap={space.xs}>
        {WHEN.map((w, i) => (
          <Chip key={w.label} label={w.label} selected={when === i} onPress={() => setWhen(i)} />
        ))}
      </Row>
      <Row wrap gap={space.xs}>
        {Array.from({ length: maxSeats }, (_, i) => i + 1).map((n) => (
          <Chip
            key={n}
            label={`${n} seat${n === 1 ? '' : 's'}`}
            selected={seatCount === n}
            onPress={() => setSeats(n)}
          />
        ))}
      </Row>

      <SectionTitle title="Fuel" />
      <Card style={{ gap: space.md }}>
        <Field
          label="Mileage (km per litre)"
          keyboardType="numeric"
          value={mileage}
          onChangeText={setMileage}
          placeholder={String(RIDE_RULES.defaultMileageKmpl[vehicle])}
          hint="Leave empty to use a typical value."
        />
        <Field
          label="Petrol price per litre"
          prefix="₹"
          keyboardType="numeric"
          value={price}
          onChangeText={setPrice}
          placeholder={String(RIDE_RULES.defaultFuelPricePaise / 100)}
        />
        <Field
          label="Note for riders (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Helmet provided, no smoking"
          maxLength={300}
        />
      </Card>

      {preview ? (
        <Card tone="brand" accessibilityLabel="Fuel cost split">
          <Text variant="heading">Fuel cost split</Text>
          <KeyValue label="Road distance (about)" value={km(preview.distanceKm)} />
          <KeyValue label="Fuel used" value={`${preview.litres} litres`} />
          <KeyValue label="Total fuel cost" value={rupees(preview.total)} />
          <KeyValue label="Each person pays, 1 rider" value={rupees(preview.one)} />
          <KeyValue
            label={`Each person pays, ${seatCount} rider${seatCount === 1 ? '' : 's'}`}
            value={rupees(preview.full)}
          />
          <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
            You pay an equal share too. Riders who choose a Karma ride pay nothing, and you earn a
            little Karma for helping.
          </Text>
        </Card>
      ) : null}

      <Pressable
        onPress={() => setPromise(!promise)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: promise }}
      >
        <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
          <Text variant="title" tone="brand">
            {promise ? '☑' : '☐'}
          </Text>
          <View style={{ flex: 1 }}>
            <Text variant="small">
              I am making this trip anyway, I have a valid licence and insurance, and I will not ask
              for more than the fuel share. Sharing for profit in a private vehicle is not allowed.
            </Text>
          </View>
        </Row>
      </Pressable>
      {error ? <ErrorBanner message={error} /> : null}
      <Button
        title="Offer my seats"
        icon="🚗"
        disabled={!from || !to || !promise}
        onPress={submit}
      />
    </Screen>
  );
}
