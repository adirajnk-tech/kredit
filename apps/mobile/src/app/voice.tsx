import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage } from '@/api';
import { SosButton } from '@/components/SosButton';
import { Button, Card, Chip, Field, Row, Screen, SectionTitle, Text } from '@/design/components';
import { color, space } from '@/design/tokens';
import { parseIntent, VOICE_EXAMPLES, type VoiceIntent } from '@/domain/voice';
import { rupees } from '@/lib/format';
import { canListen, listenOnce, speak, stopSpeaking } from '@/lib/speech';
import { useMe } from '@/state/session';

const SCREENS = {
  rides: '/rides',
  skills: '/skills',
  places: '/places',
  events: '/events',
  jobs: '/jobs',
  help: '/support',
  verify: '/verification',
} as const;

/**
 * Ask KREDIT by voice: it listens (or takes typed or keyboard-dictated text), works out what you
 * want, says the answer aloud and opens the right screen. Helpful for people who read little.
 */
export default function Voice() {
  const me = useMe();
  const lang = me.user.language;
  const hi = lang === 'hi' || lang === 'mr' || lang === 'kok';
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [showSos, setShowSos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      stopSpeaking();
    },
    [],
  );

  const say = (en: string, hiText: string) => {
    const line = hi ? hiText : en;
    setAnswer(line);
    speak(line, hi ? 'hi' : 'en');
  };

  const handle = async (said: string) => {
    setError(null);
    setShowSos(false);
    const intent: VoiceIntent = parseIntent(said);
    try {
      switch (intent.kind) {
        case 'sos':
          setShowSos(true);
          say(
            'If you are in danger, call 112 now. Press SOS to alert the KREDIT safety team.',
            'अगर आप खतरे में हैं, तो अभी 112 पर कॉल करें। KREDIT टीम को बताने के लिए SOS दबाएँ।',
          );
          return;
        case 'post_job':
          say('Okay, let us post your job.', 'ठीक है, आपका काम पोस्ट करते हैं।');
          router.push(
            intent.category
              ? { pathname: '/task/new', params: { category: intent.category } }
              : '/task/new',
          );
          return;
        case 'read_offers': {
          const offers = (await api.listOffers()).filter((o) => o.offer.status === 'pending');
          if (!offers.length) {
            say('You have no new job offers right now.', 'अभी आपके लिए कोई नया काम नहीं है।');
            return;
          }
          const first = offers[0]!;
          say(
            `You have ${offers.length} job offer${offers.length === 1 ? '' : 's'}. First: ${first.task.title}, for ${rupees(first.task.budgetPaise)}.`,
            `आपके लिए ${offers.length} काम हैं। पहला: ${first.task.title}, ${rupees(first.task.budgetPaise)} में।`,
          );
          return;
        }
        case 'read_karma': {
          const [k, p] = await Promise.all([api.getKarma(), api.getProgress()]);
          say(
            `Your Karma is ${k.score}. You are level ${p.level}, ${p.levelName}.${p.streakWeeks ? ` ${p.streakWeeks}-week streak!` : ''}`,
            `आपका कर्म ${k.score} है। आप लेवल ${p.level}, ${p.levelName} पर हैं।`,
          );
          return;
        }
        case 'open': {
          const names = {
            rides: ['Opening shared rides.', 'सवारी खोल रहे हैं।'],
            skills: ['Opening skills.', 'स्किल्स खोल रहे हैं।'],
            places: ['Opening place ratings.', 'जगहों की रेटिंग खोल रहे हैं।'],
            events: ['Opening community events.', 'कम्युनिटी इवेंट खोल रहे हैं।'],
            jobs: ['Opening your jobs.', 'आपके काम खोल रहे हैं।'],
            help: ['Opening help.', 'सहायता खोल रहे हैं।'],
            verify: ['Opening verification.', 'वेरिफिकेशन खोल रहे हैं।'],
          } as const;
          const [en, h] = names[intent.screen];
          say(en, h);
          router.push(SCREENS[intent.screen]);
          return;
        }
        default:
          say(
            'Sorry, I did not get that. Try: I need a plumber.',
            'माफ़ कीजिए, समझ नहीं आया। ऐसे बोलिए: प्लंबर चाहिए।',
          );
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const listen = async () => {
    setError(null);
    setListening(true);
    try {
      const heard = await listenOnce(hi ? 'hi' : 'en');
      setText(heard);
      if (heard) await handle(heard);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setListening(false);
    }
  };

  return (
    <Screen>
      <Card tone="brand" style={{ alignItems: 'center', gap: space.sm }}>
        <Text style={{ fontSize: 48, lineHeight: 56 }}>{listening ? '👂' : '🎙️'}</Text>
        <Text variant="title" center>
          {listening ? 'Listening…' : 'Ask KREDIT'}
        </Text>
        <Text tone="soft" center variant="small">
          Speak in English or Hindi. KREDIT answers aloud.
        </Text>
        {canListen() ? (
          <View style={{ alignSelf: 'stretch' }}>
            <Button
              title={listening ? 'Listening…' : 'Tap and speak'}
              icon="🎤"
              loading={listening}
              onPress={listen}
            />
          </View>
        ) : null}
      </Card>

      <Field
        label={canListen() ? 'Or type' : 'Say or type'}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => handle(text)}
        placeholder="e.g. I need a plumber"
        returnKeyType="go"
        hint={canListen() ? undefined : 'Tap 🎤 on your keyboard to speak instead of typing.'}
      />
      <Button title="Go" variant="secondary" disabled={!text.trim()} onPress={() => handle(text)} />

      {answer ? (
        <Card tone="marigold">
          <Row gap={space.sm}>
            <Text style={{ fontSize: 22 }}>🔊</Text>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {answer}
            </Text>
          </Row>
        </Card>
      ) : null}
      {error ? (
        <Text tone="danger" variant="small">
          {error}
        </Text>
      ) : null}
      {showSos ? <SosButton /> : null}

      <SectionTitle title="Try saying" />
      <Row wrap gap={space.xs}>
        {VOICE_EXAMPLES.map((e) => (
          <Chip
            key={e}
            label={`“${e}”`}
            onPress={() => {
              setText(e);
              handle(e);
            }}
          />
        ))}
      </Row>
      <Text variant="small" tone="muted" style={{ marginTop: space.md, color: color.inkMuted }}>
        Your voice is turned into text by your phone or browser. KREDIT does not record or keep
        audio.
      </Text>
    </Screen>
  );
}
