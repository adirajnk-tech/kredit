import { useState } from 'react';
import { View } from 'react-native';
import type { NamedPoint } from '@/api';
import { Chip, Field, Row, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { GOA_SPOTS, nearestSpot } from '@/lib/goa-places';
import { currentLocation } from '@/lib/location';

/**
 * Pick a pickup or drop point: type to filter well-known places across Goa, or use the phone's
 * location. Coordinates come from the list or GPS, so nobody has to know them.
 */
export function SpotPicker({
  label,
  value,
  onChange,
  allowHere = true,
}: {
  label: string;
  value: NamedPoint | null;
  onChange: (p: NamedPoint) => void;
  allowHere?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = GOA_SPOTS.filter((s) =>
    words.every((w) => `${s.label} ${s.region}`.toLowerCase().includes(w)),
  ).slice(0, query ? 8 : 6);

  const pickHere = async () => {
    setLocating(true);
    setNote(null);
    const here = await currentLocation();
    setLocating(false);
    if (!here) {
      setNote('Location is off. Pick a place from the list instead.');
      return;
    }
    const near = nearestSpot(here);
    onChange({ lat: here.lat, lng: here.lng, label: `Near ${near.label}` });
  };

  return (
    <View style={{ gap: space.sm }}>
      <Field
        label={label}
        value={query}
        onChangeText={setQuery}
        placeholder={value ? value.label : 'Type a place, e.g. Mapusa'}
        hint={value ? `Chosen: ${value.label}` : undefined}
      />
      <Row wrap gap={space.xs}>
        {allowHere ? (
          <Chip label={locating ? 'Finding you…' : '📍 Where I am'} onPress={pickHere} />
        ) : null}
        {matches.map((s) => (
          <Chip
            key={s.label}
            label={s.label}
            selected={value?.label === s.label}
            onPress={() => {
              onChange({ lat: s.lat, lng: s.lng, label: s.label });
              setQuery('');
            }}
          />
        ))}
      </Row>
      {note ? (
        <Text variant="small" tone="warning">
          {note}
        </Text>
      ) : null}
    </View>
  );
}
