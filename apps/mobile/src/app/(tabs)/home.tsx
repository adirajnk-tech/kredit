import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorMessage } from '@/api';
import { KarmaRing } from '@/components/KarmaRing';
import { OfferCard } from '@/components/OfferCard';
import { TaskCard } from '@/components/TaskCard';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Row,
  Screen,
  SectionTitle,
  Stack,
  Text,
} from '@/design/components';
import { color, radius, space } from '@/design/tokens';
import { nextBand } from '@/domain/karma';
import { categoryIcon, useCategories } from '@/lib/categories';
import { currentLocation } from '@/lib/location';
import { type AppMode, useMe, useSession } from '@/state/session';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

const ACTIVE = ['open', 'offered', 'assigned', 'in_progress', 'completed', 'paid', 'disputed'];
const POPULAR = [
  'plumber',
  'electrician',
  'house-cleaning',
  'villa-housekeeping',
  'cook',
  'ac-repair',
  'gardening',
  'carpenter',
];

function ModeSwitch({ mode, setMode }: { mode: AppMode; setMode: (m: AppMode) => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: color.brandDark,
        borderRadius: radius.pill,
        padding: 4,
      }}
    >
      {(['hire', 'work'] as const).map((m) => (
        <Pressable
          key={m}
          onPress={() => setMode(m)}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === m }}
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: radius.pill,
            alignItems: 'center',
            backgroundColor: mode === m ? color.white : 'transparent',
          }}
        >
          <Text variant="bodyStrong" style={{ color: mode === m ? color.brand : color.white }}>
            {m === 'hire' ? '🏠  Hire help' : '🧰  Find work'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Header({ mode, setMode }: { mode: AppMode; setMode: (m: AppMode) => void }) {
  const me = useMe();
  const insets = useSafeAreaInsets();
  const first = me.user.displayName?.split(' ')[0] ?? 'there';
  return (
    <View
      style={{
        backgroundColor: color.brand,
        paddingTop: space.lg + Math.max(0, insets.top - 40),
        paddingBottom: space.xl,
        paddingHorizontal: space.lg,
        alignItems: 'center',
      }}
    >
      <View style={{ width: '100%', maxWidth: 640, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="title" tone="white" style={{ flex: 1 }}>
            Namaste, {first} 👋
          </Text>
          <Pressable
            onPress={() => router.push('/voice')}
            accessibilityRole="button"
            accessibilityLabel="Ask KREDIT by voice"
            style={{
              backgroundColor: color.white,
              borderRadius: radius.pill,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
            }}
          >
            <Text variant="small" tone="brand" style={{ fontWeight: '700' }}>
              🎙️ Ask
            </Text>
          </Pressable>
        </Row>
        <ModeSwitch mode={mode} setMode={setMode} />
      </View>
    </View>
  );
}

function HireHome() {
  const categories = useCategories();
  const tasks = useAsync(() => api.listTasks('customer'), [], { pollMs: 4000 });
  const active = (tasks.data ?? []).filter((t) => ACTIVE.includes(t.status));
  const popular = POPULAR.map((s) => categories.find((c) => c.slug === s)).filter((c) => !!c);
  return (
    <>
      <Card>
        <Text variant="heading">What do you need done?</Text>
        <Text tone="soft" style={{ marginBottom: space.md }}>
          Trusted workers near you, ranked by Karma.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {popular.map((c) => (
            <Pressable
              key={c.slug}
              onPress={() => router.push(`/task/new?category=${c.slug}`)}
              accessibilityRole="button"
              accessibilityLabel={`Hire ${c.names.en}`}
              style={({ pressed }) => ({
                width: '23%',
                minWidth: 72,
                flexGrow: 1,
                alignItems: 'center',
                paddingVertical: space.md,
                borderRadius: radius.md,
                backgroundColor: pressed ? color.brandSoft : color.paper,
              })}
            >
              <Text style={{ fontSize: 26, lineHeight: 32 }}>{categoryIcon(c)}</Text>
              <Text variant="small" center numberOfLines={1} style={{ marginTop: 2 }}>
                {c.names.en}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: space.md }}>
          <Button title="Post a job" icon="＋" onPress={() => router.push('/task/new')} />
        </View>
      </Card>
      <SectionTitle
        title="Your active jobs"
        action={
          <Button title="All jobs" variant="ghost" size="sm" onPress={() => router.push('/jobs')} />
        }
      />
      {tasks.error ? <ErrorBanner message={tasks.error} onRetry={tasks.reload} /> : null}
      {tasks.data && active.length === 0 ? (
        <EmptyState
          icon="🧾"
          title="No active jobs"
          body="Post a job and we will suggest the best workers nearby in seconds."
        />
      ) : (
        active.map((t) => <TaskCard key={t.id} task={t} />)
      )}
      <Card tone="marigold">
        <Text variant="bodyStrong">Why KREDIT workers?</Text>
        <Text tone="soft" variant="small">
          Karma only grows from real, paid, rated jobs. Start and finish codes prove the worker
          came. You pay the worker directly on UPI. No commission in the pilot.
        </Text>
      </Card>
    </>
  );
}

function WorkHome() {
  const me = useMe();
  const { refreshMe } = useSession();
  const toast = useToast();
  const offers = useAsync(() => api.listOffers(), [], { pollMs: 5000 });
  const jobs = useAsync(() => api.listTasks('worker'), [], { pollMs: 5000 });
  const karma = useAsync(() => api.getKarma(), []);
  const [available, setAvailable] = useState(me.worker?.isAvailable ?? false);
  const [error, setError] = useState<string | null>(null);

  if (!me.worker) {
    return (
      <EmptyState
        icon="🧰"
        title="Set up your work profile"
        body="Tell us your skills and UPI ID. Customers near you will start sending offers."
        action={
          <Button title="Set up in 1 minute" onPress={() => router.push('/worker-setup?first=1')} />
        }
      />
    );
  }

  const toggle = async (value: boolean) => {
    setError(null);
    setAvailable(value);
    try {
      const location = value ? await currentLocation() : null;
      await api.setAvailability(value, location ?? undefined);
      await refreshMe();
      toast(value ? 'You are available for work' : 'You are offline', value ? 'success' : 'info');
    } catch (e) {
      setAvailable(!value);
      setError(errorMessage(e));
    }
  };

  const active = (jobs.data ?? []).filter((t) =>
    ['assigned', 'in_progress', 'completed', 'paid'].includes(t.status),
  );
  const k = karma.data;
  const next = k ? nextBand(k.score) : null;
  return (
    <>
      <Card tone={available ? 'brand' : 'card'}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text variant="heading">{available ? '🟢 Available for work' : '⚪ Offline'}</Text>
            <Text variant="small" tone="soft">
              {available
                ? 'Customers within your area can send you offers.'
                : 'Turn on to get job offers.'}
            </Text>
          </View>
          <Switch
            value={available}
            onValueChange={toggle}
            trackColor={{ true: color.brand, false: color.line }}
            thumbColor={color.white}
            accessibilityLabel="Available for work"
          />
        </Row>
        {error ? <Text tone="danger">{error}</Text> : null}
      </Card>

      {k ? (
        <Card onPress={() => router.push('/karma')} accessibilityLabel="Open my Karma">
          <Row gap={space.lg}>
            <KarmaRing score={k.score} band={k.band} size={96} />
            <View style={{ flex: 1 }}>
              <Text variant="heading">Your Karma</Text>
              <Text tone="soft" variant="small">
                {next
                  ? `${next.needed} more to reach ${next.band[0]!.toUpperCase()}${next.band.slice(1)}.`
                  : 'Top of your area. Keep it up!'}
              </Text>
              <Text tone="brand" variant="small" style={{ marginTop: space.xs, fontWeight: '700' }}>
                See how it is calculated ›
              </Text>
            </View>
          </Row>
        </Card>
      ) : null}

      <SectionTitle title={`New offers${offers.data?.length ? ` (${offers.data.length})` : ''}`} />
      {offers.error ? <ErrorBanner message={offers.error} onRetry={offers.reload} /> : null}
      {offers.data && offers.data.length === 0 ? (
        <EmptyState
          icon="📭"
          title="No offers right now"
          body={
            available
              ? 'Stay available. Offers arrive here and expire in 15 minutes.'
              : 'Go available to receive offers.'
          }
        />
      ) : (
        (offers.data ?? []).map((o) => (
          <OfferCard
            key={o.offer.id}
            item={o}
            onDone={(accepted, taskId) => {
              offers.reload();
              jobs.reload();
              if (accepted) router.push(`/task/${taskId}`);
            }}
          />
        ))
      )}

      <SectionTitle title="Your jobs" />
      {jobs.data && active.length === 0 ? (
        <Text tone="muted">Accepted jobs appear here.</Text>
      ) : (
        active.map((t) => <TaskCard key={t.id} task={t} />)
      )}
    </>
  );
}

export default function Home() {
  const { mode, setMode } = useSession();
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <Header mode={mode} setMode={setMode} />
      <View style={{ flex: 1, marginTop: -space.md }}>
        <Screen>
          <Stack>{mode === 'hire' ? <HireHome /> : <WorkHome />}</Stack>
        </Screen>
      </View>
    </View>
  );
}
