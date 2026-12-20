import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/api';
import { Button, Card, Chip, Field, Row, Screen, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { categoryIcon, useCategories } from '@/lib/categories';
import { currentLocation, PANAJI } from '@/lib/location';
import { useMe, useSession } from '@/state/session';
import { useToast } from '@/state/toast';

export default function WorkerSetup() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const me = useMe();
  const { refreshMe } = useSession();
  const toast = useToast();
  const categories = useCategories();
  const existing = me.worker;
  const [skills, setSkills] = useState<string[]>(existing?.skills ?? []);
  const [headline, setHeadline] = useState(existing?.headline ?? '');
  const [upi, setUpi] = useState(existing?.upiVpa ?? '');
  const [radius, setRadius] = useState(existing?.radiusKm ?? 10);
  const [years, setYears] = useState(existing?.yearsExperience?.toString() ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) setSkills(existing.skills);
  }, [existing]);

  const toggle = (slug: string) =>
    setSkills((s) =>
      s.includes(slug) ? s.filter((x) => x !== slug) : s.length >= 10 ? s : [...s, slug],
    );

  const save = async () => {
    setError(null);
    if (skills.length === 0) return setError('Choose at least one skill');
    if (!/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi.trim()))
      return setError('Enter your UPI ID, like name@okaxis');
    try {
      const location = (await currentLocation()) ?? me.user.home ?? PANAJI;
      await api.upsertWorkerProfile({
        skills,
        headline: headline.trim() || null,
        upiVpa: upi.trim(),
        radiusKm: radius,
        yearsExperience: years ? Number(years) : null,
        location: { lat: location.lat, lng: location.lng },
      });
      await refreshMe();
      toast('Work profile saved');
      if (first) router.replace('/home');
      else router.back();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen footer={<Button title={first ? 'Start getting work' : 'Save'} onPress={save} />}>
      <Text variant="title">What work do you do?</Text>
      <Text tone="soft">Pick up to 10. Customers nearby who need these will see you.</Text>
      <Row wrap>
        {categories.map((c) => (
          <Chip
            key={c.slug}
            label={`${categoryIcon(c)} ${c.names.en}`}
            selected={skills.includes(c.slug)}
            onPress={() => toggle(c.slug)}
          />
        ))}
      </Row>
      <Field
        label="One line about you (optional)"
        value={headline}
        onChangeText={setHeadline}
        placeholder="e.g. Plumber, 8 years, villas and flats"
        maxLength={120}
      />
      <Field
        label="Years of experience (optional)"
        value={years}
        onChangeText={(t) => setYears(t.replace(/\D/g, '').slice(0, 2))}
        keyboardType="number-pad"
      />
      <Field
        label="UPI ID for payments"
        value={upi}
        onChangeText={setUpi}
        autoCapitalize="none"
        placeholder="name@okaxis"
        hint="Customers pay you directly. KREDIT never holds your money."
      />
      <Text variant="caption" tone="soft">
        HOW FAR WILL YOU TRAVEL?
      </Text>
      <Row wrap>
        {[3, 5, 10, 15, 25].map((km) => (
          <Chip
            key={km}
            label={`${km} km`}
            selected={radius === km}
            onPress={() => setRadius(km)}
          />
        ))}
      </Row>
      <Card tone="info">
        <Text variant="small">
          📍 We use your location to match you with nearby jobs and to prove you reached a job. It
          is never shown to customers before you accept.
        </Text>
      </Card>
      {error ? <Text tone="danger">{error}</Text> : null}
      <Text variant="small" tone="muted" style={{ marginTop: space.sm }}>
        You can change this any time from the Me tab.
      </Text>
    </Screen>
  );
}
