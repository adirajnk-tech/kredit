import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { api, errorMessage, type SkillExchange } from '@/api';
import {
  Button,
  Card,
  Chip,
  ErrorBanner,
  Field,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { toPaise } from '@/lib/format';
import { PANAJI } from '@/lib/location';
import { useMe } from '@/state/session';

const IDEAS = [
  'Spoken English',
  'Konkani',
  'Cooking',
  'Phone and UPI help',
  'Tailoring',
  'Swimming',
  'Maths tuition',
  'Guitar',
];

/** List something you can teach or help with. */
export default function NewSkill() {
  const me = useMe();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [exchange, setExchange] = useState<SkillExchange>('either');
  const [rate, setRate] = useState('');
  const [remote, setRemote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const location = me.user.home ?? me.worker?.location ?? PANAJI;

  const submit = async () => {
    setError(null);
    try {
      await api.createSkill({
        title: title.trim(),
        description: description.trim() || null,
        exchange,
        ratePaise: exchange === 'karma' ? null : toPaise(rate),
        location,
        area: me.user.area ?? null,
        remote,
        tags: title
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 2)
          .slice(0, 5),
      });
      router.replace('/skills');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen>
      <SectionTitle title="What can you teach?" />
      <Row wrap gap={space.xs}>
        {IDEAS.map((i) => (
          <Chip key={i} label={i} selected={title === i} onPress={() => setTitle(i)} />
        ))}
      </Row>
      <Field
        label="Title"
        value={title}
        onChangeText={setTitle}
        maxLength={100}
        placeholder="e.g. Spoken English for work"
      />
      <Field
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={1000}
        placeholder="Who is it for, how long is a session, where you can meet"
      />
      <SectionTitle title="In return" />
      <Row wrap gap={space.xs}>
        <Chip
          label="💸 Money"
          selected={exchange === 'money'}
          onPress={() => setExchange('money')}
        />
        <Chip
          label="✨ Karma"
          selected={exchange === 'karma'}
          onPress={() => setExchange('karma')}
        />
        <Chip
          label="Either"
          selected={exchange === 'either'}
          onPress={() => setExchange('either')}
        />
      </Row>
      {exchange !== 'karma' ? (
        <Field
          label="Price per session"
          prefix="₹"
          keyboardType="numeric"
          value={rate}
          onChangeText={setRate}
          placeholder="200"
          hint="Paid directly to you after the session. Never ask for an advance."
        />
      ) : (
        <Card tone="marigold">
          <Text variant="small">
            Teach for free and earn a little Karma each time a learner confirms a session.
          </Text>
        </Card>
      )}
      <Pressable
        onPress={() => setRemote(!remote)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: remote }}
      >
        <Row gap={space.sm}>
          <Text variant="title" tone="brand">
            {remote ? '☑' : '☐'}
          </Text>
          <Text>I can also teach over a video call</Text>
        </Row>
      </Pressable>
      {error ? <ErrorBanner message={error} /> : null}
      <Button title="Publish" icon="🎓" disabled={title.trim().length < 3} onPress={submit} />
    </Screen>
  );
}
