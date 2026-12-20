import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, errorMessage } from '@/api';
import { Button, Card, Chip, Field, Row, Screen, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { categoryIcon, useCategories } from '@/lib/categories';
import { rupees, toPaise } from '@/lib/format';
import { currentLocation, inIndia, PANAJI } from '@/lib/location';
import { useMe } from '@/state/session';
import { useToast } from '@/state/toast';

const WHEN = [
  { key: 'now', label: 'As soon as possible', hours: 1 },
  { key: 'today', label: 'Later today', hours: 4 },
  { key: 'tomorrow', label: 'Tomorrow morning', hours: 0 },
] as const;

function scheduledFor(key: (typeof WHEN)[number]['key']): string {
  const now = new Date();
  if (key === 'tomorrow') {
    // 10:00 IST tomorrow = 04:30 UTC.
    const t = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 4, 30),
    );
    return t.toISOString();
  }
  return new Date(now.getTime() + (key === 'now' ? 1 : 4) * 3_600_000).toISOString();
}

export default function NewTask() {
  const params = useLocalSearchParams<{ category?: string }>();
  const me = useMe();
  const toast = useToast();
  const categories = useCategories();
  const [category, setCategory] = useState(params.category ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [address, setAddress] = useState(me.user.area ?? '');
  const [when, setWhen] = useState<(typeof WHEN)[number]['key']>('now');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const selected = categories.find((c) => c.slug === category);
  const budgetPaise = toPaise(budget);

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!category) next.category = 'Choose a service';
    if (title.trim().length < 3) next.title = 'Describe the job in a few words';
    if (!budgetPaise || budgetPaise < 5_000) next.budget = 'Minimum ₹50';
    else if (budgetPaise > 10_000_000) next.budget = 'Maximum ₹1,00,000';
    setErrors(next);
    if (Object.keys(next).length) return;
    setError(null);
    try {
      const here = await currentLocation();
      const location = here && inIndia(here) ? here : (me.user.home ?? PANAJI);
      const task = await api.postTask({
        categorySlug: category,
        title: title.trim(),
        description: description.trim() || null,
        addressText: address.trim() || null,
        budgetPaise: budgetPaise!,
        scheduledFor: scheduledFor(when),
        location: { lat: location.lat, lng: location.lng },
      });
      toast('Job posted. Here are the best workers nearby.');
      router.replace(`/task/${task.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen
      footer={
        <Button
          title={budgetPaise ? `Find workers · ${rupees(budgetPaise)}` : 'Find workers'}
          onPress={submit}
        />
      }
    >
      <Text variant="caption" tone="soft">
        SERVICE
      </Text>
      {selected ? (
        <Card tone="brand">
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">
              {categoryIcon(selected)} {selected.names.en}
            </Text>
            <Button title="Change" variant="ghost" size="sm" onPress={() => setCategory('')} />
          </Row>
        </Card>
      ) : (
        <Row wrap>
          {categories.map((c) => (
            <Chip
              key={c.slug}
              label={`${categoryIcon(c)} ${c.names.en}`}
              onPress={() => setCategory(c.slug)}
            />
          ))}
        </Row>
      )}
      {errors.category ? <Text tone="danger">{errors.category}</Text> : null}

      <Field
        label="What needs doing?"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Kitchen tap leaking"
        maxLength={120}
        error={errors.title}
      />
      <Field
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="Anything the worker should know: floor, parking, tools…"
        multiline
        maxLength={2000}
      />
      <Field
        label="Your budget"
        prefix="₹"
        value={budget}
        onChangeText={(t) => setBudget(t.replace(/[^\d]/g, '').slice(0, 6))}
        keyboardType="number-pad"
        placeholder="500"
        error={errors.budget}
        hint="Jobs of ₹100 or more earn the worker Karma."
      />
      <Text variant="caption" tone="soft">
        WHEN
      </Text>
      <Row wrap>
        {WHEN.map((w) => (
          <Chip
            key={w.key}
            label={w.label}
            selected={when === w.key}
            onPress={() => setWhen(w.key)}
          />
        ))}
      </Row>
      <Field
        label="Address or landmark"
        value={address}
        onChangeText={setAddress}
        placeholder="e.g. Villa 3, Casa Azul, Candolim"
        hint="Shared with the worker only after they accept."
      />
      {error ? <Text tone="danger">{error}</Text> : null}
      <Text variant="small" tone="muted" style={{ marginTop: space.sm }}>
        We use your current location as the job pin. Workers only see an area of about 1 km until
        they accept.
      </Text>
    </Screen>
  );
}
