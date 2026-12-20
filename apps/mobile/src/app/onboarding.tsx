import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, isDemo, type Language } from '@/api';
import { Button, Card, Chip, Field, Row, Screen, Stack, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { useSession } from '@/state/session';

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'kok', label: 'कोंकणी' },
  { code: 'mr', label: 'मराठी' },
];

const INTENTS = [
  {
    key: 'hire',
    icon: '🏠',
    title: 'I want to hire',
    body: 'Find trusted help for home, villa or business',
  },
  { key: 'work', icon: '🧰', title: 'I want work', body: 'Get job offers and build your Karma' },
  { key: 'both', icon: '🤝', title: 'Both', body: 'Hire sometimes, work sometimes' },
] as const;

const TERMS_VERSION = '2026-12';

export default function Onboarding() {
  const { refreshMe, setMode } = useSession();
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [language, setLanguage] = useState<Language>('en');
  const [intent, setIntent] = useState<(typeof INTENTS)[number]['key']>('hire');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Enter your name');
    if (!agreed) return setError('Please accept the Terms and Privacy Policy to continue');
    try {
      await api.updateMe({ displayName: name.trim(), language, area: area.trim() || null });
      if (isDemo) globalThis.localStorage?.setItem('kredit.demoName', name.trim());
      await api.recordConsent('terms', true, TERMS_VERSION);
      await api.recordConsent('privacy', true, TERMS_VERSION);
      await refreshMe();
      if (intent === 'hire') {
        setMode('hire');
        router.replace('/home');
      } else {
        setMode('work');
        router.replace('/worker-setup?first=1');
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen footer={<Button title="Continue" onPress={save} />}>
      <Text variant="title">Welcome to KREDIT</Text>
      <Field
        label="Your name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Ramesh Naik"
        autoComplete="name"
      />
      <Field
        label="Area (optional)"
        value={area}
        onChangeText={setArea}
        placeholder="e.g. Porvorim"
      />

      <Text variant="caption" tone="soft">
        LANGUAGE
      </Text>
      <Row wrap>
        {LANGUAGES.map((l) => (
          <Chip
            key={l.code}
            label={l.label}
            selected={language === l.code}
            onPress={() => setLanguage(l.code)}
          />
        ))}
      </Row>

      <Text variant="caption" tone="soft" style={{ marginTop: space.sm }}>
        WHAT BRINGS YOU HERE?
      </Text>
      <Stack gap={space.sm}>
        {INTENTS.map((i) => (
          <Card
            key={i.key}
            onPress={() => setIntent(i.key)}
            tone={intent === i.key ? 'brand' : 'card'}
            accessibilityLabel={i.title}
          >
            <Row gap={space.md}>
              <Text style={{ fontSize: 28, lineHeight: 34 }}>{i.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text variant="heading">{i.title}</Text>
                <Text tone="soft">{i.body}</Text>
              </View>
              <Text variant="heading" tone="brand">
                {intent === i.key ? '●' : '○'}
              </Text>
            </Row>
          </Card>
        ))}
      </Stack>

      <Card onPress={() => setAgreed(!agreed)} accessibilityLabel="Accept terms and privacy policy">
        <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
          <Text variant="heading" tone="brand">
            {agreed ? '☑' : '☐'}
          </Text>
          <Text style={{ flex: 1 }}>
            I am 18 or older and agree to the Terms and Privacy Policy. KREDIT never asks for
            Aadhaar and never sells my data.
          </Text>
        </Row>
      </Card>
      {error ? <Text tone="danger">{error}</Text> : null}
    </Screen>
  );
}
