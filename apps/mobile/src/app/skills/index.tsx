import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, type SkillListing, type SkillSession } from '@/api';
import { ReportButton } from '@/components/ReportButton';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  Field,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { color, space } from '@/design/tokens';
import { callNumber, whatsappNumber } from '@/lib/contact';
import { km, relative, rupees } from '@/lib/format';
import { PANAJI } from '@/lib/location';
import { BADGE_LABEL } from '@/lib/verification';
import { useMe } from '@/state/session';
import { useAsync } from '@/state/use-async';

const EXCHANGE_LABEL = {
  money: '💸 For money',
  karma: '✨ For Karma',
  either: '💸 or ✨',
} as const;

const SESSION_LABEL: Record<SkillSession['status'], string> = {
  requested: 'Waiting for an answer',
  accepted: 'Agreed: fix a time',
  declined: 'Declined',
  cancelled: 'Cancelled',
  completed: 'Done',
};

function ListingCard({ listing, onAsked }: { listing: SkillListing; onAsked: () => void }) {
  const [open, setOpen] = useState(false);
  const [exchange, setExchange] = useState<'money' | 'karma'>(
    listing.exchange === 'money' ? 'money' : 'karma',
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ask = async () => {
    setError(null);
    try {
      await api.requestSkill(listing.id, exchange, message);
      setOpen(false);
      setMessage('');
      onAsked();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text variant="heading" style={{ flex: 1 }}>
          {listing.title}
        </Text>
        <Badge label={EXCHANGE_LABEL[listing.exchange]} tone="marigold" />
      </Row>
      {listing.description ? (
        <Text variant="small" tone="soft" style={{ marginTop: space.xs }}>
          {listing.description}
        </Text>
      ) : null}
      <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
        <Badge label={`🧑 ${listing.provider?.displayName ?? 'Member'}`} tone="brand" />
        {(listing.provider?.badges ?? [])
          .filter((b) => b !== 'phone')
          .map((b) => (
            <Badge key={b} label={BADGE_LABEL[b as keyof typeof BADGE_LABEL] ?? b} tone="success" />
          ))}
        {listing.ratePaise && listing.exchange !== 'karma' ? (
          <Badge label={`${rupees(listing.ratePaise)} a session`} />
        ) : null}
        <Badge
          label={
            listing.remote
              ? '📱 Online too'
              : `📍 ${listing.area ?? ''}${listing.distanceKm != null ? ` · ${km(listing.distanceKm)}` : ''}`
          }
        />
      </Row>
      {open ? (
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {listing.exchange === 'either' ? (
            <Row gap={space.xs}>
              <Chip
                label="💸 Pay money"
                selected={exchange === 'money'}
                onPress={() => setExchange('money')}
              />
              <Chip
                label="✨ For Karma"
                selected={exchange === 'karma'}
                onPress={() => setExchange('karma')}
              />
            </Row>
          ) : null}
          <Field
            label="Message"
            value={message}
            onChangeText={setMessage}
            placeholder="What do you want to learn, and when are you free?"
            multiline
            maxLength={500}
          />
          {error ? (
            <Text variant="small" tone="danger">
              {error}
            </Text>
          ) : null}
          <Button title="Send request" disabled={message.trim().length < 5} onPress={ask} />
        </View>
      ) : (
        <View style={{ marginTop: space.sm }}>
          <Button
            title="Ask to learn"
            size="sm"
            variant="secondary"
            onPress={() => setOpen(true)}
          />
        </View>
      )}
      <View style={{ marginTop: space.xs }}>
        <ReportButton targetType="skill" targetId={listing.id} what="this listing" />
      </View>
    </Card>
  );
}

function SessionCard({ s, onChange }: { s: SkillSession; onChange: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const other = s.otherPerson.displayName ?? 'Member';
  return (
    <Card style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{s.title}</Text>
          <Text variant="small" tone="soft">
            {s.role === 'provider' ? `${other} wants to learn` : `With ${other}`} ·{' '}
            {s.exchange === 'karma' ? '✨ Karma' : '💸 Money'} · {relative(s.createdAt)}
          </Text>
        </View>
        <Badge
          label={SESSION_LABEL[s.status]}
          tone={s.status === 'accepted' ? 'success' : s.status === 'requested' ? 'info' : 'neutral'}
        />
      </Row>
      <Text
        variant="small"
        style={{ borderLeftWidth: 3, borderLeftColor: color.line, paddingLeft: space.sm }}
      >
        {s.message}
      </Text>
      {s.status === 'requested' && s.role === 'provider' ? (
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}>
            <Button
              title="Accept"
              size="sm"
              onPress={() => act(() => api.respondToSkill(s.id, true))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="Decline"
              size="sm"
              variant="secondary"
              onPress={() => act(() => api.respondToSkill(s.id, false))}
            />
          </View>
        </Row>
      ) : null}
      {s.status === 'accepted' && s.otherPerson.phone ? (
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}>
            <Button
              title="Call"
              icon="📞"
              size="sm"
              onPress={() => callNumber(s.otherPerson.phone!)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="WhatsApp"
              icon="💬"
              size="sm"
              variant="secondary"
              onPress={() =>
                whatsappNumber(s.otherPerson.phone!, `Hi ${other}, about "${s.title}" on KREDIT.`)
              }
            />
          </View>
        </Row>
      ) : null}
      {s.status === 'accepted' && s.role === 'learner' ? (
        <View style={{ gap: space.xs }}>
          <Text variant="small" tone="soft">
            After the session, rate it:
          </Text>
          <Row gap={space.xs}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip
                key={n}
                label={'★'.repeat(n)}
                onPress={() => act(() => api.completeSkill(s.id, n))}
              />
            ))}
          </Row>
        </View>
      ) : null}
      {s.status === 'requested' || s.status === 'accepted' ? (
        <Button
          title="Cancel"
          size="sm"
          variant="ghost"
          onPress={() => act(() => api.cancelSkill(s.id))}
        />
      ) : null}
      {s.status === 'completed' && s.stars ? (
        <Text variant="small" tone="success">
          Rated {'★'.repeat(s.stars)}
        </Text>
      ) : null}
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

/** Skill exchange: teach what you know, learn what you need, for money or for Karma. */
export default function Skills() {
  const me = useMe();
  const near = me.user.home ?? me.worker?.location ?? PANAJI;
  const [q, setQ] = useState('');
  const [exchange, setExchange] = useState<'money' | 'karma' | undefined>();
  const [query, setQuery] = useState('');
  const found = useAsync(
    () => api.searchSkills({ near, q: query || undefined, exchange }),
    [near.lat, near.lng, query, exchange],
  );
  const mine = useAsync(() => api.listMySkills(), [], { pollMs: 5000 });
  const active = (mine.data?.sessions ?? []).filter(
    (s) => s.status === 'requested' || s.status === 'accepted',
  );
  const past = (mine.data?.sessions ?? []).filter((s) => s.status === 'completed').slice(0, 5);
  return (
    <Screen
      refreshing={found.refreshing}
      onRefresh={() => {
        found.refresh();
        mine.reload();
      }}
    >
      <Card tone="info">
        <Text variant="small" tone="soft">
          Meet in a public place the first time. Never pay a “registration fee” or advance to
          anyone. Teaching for Karma earns you a little Karma when the learner confirms.
        </Text>
      </Card>

      {active.length ? <SectionTitle title="My requests" /> : null}
      {active.map((s) => (
        <SessionCard key={s.id} s={s} onChange={mine.reload} />
      ))}

      <SectionTitle
        title="Learn something"
        action={
          <Button
            title="Teach a skill"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/skills/new')}
          />
        }
      />
      <Field
        label="Search"
        value={q}
        onChangeText={setQ}
        onSubmitEditing={() => setQuery(q.trim())}
        onBlur={() => setQuery(q.trim())}
        placeholder="English, cooking, phone help…"
        returnKeyType="search"
      />
      <Row gap={space.xs}>
        <Chip label="All" selected={!exchange} onPress={() => setExchange(undefined)} />
        <Chip
          label="💸 For money"
          selected={exchange === 'money'}
          onPress={() => setExchange('money')}
        />
        <Chip
          label="✨ For Karma"
          selected={exchange === 'karma'}
          onPress={() => setExchange('karma')}
        />
      </Row>
      {found.loading && !found.data ? <Loading label="Finding skills near you" /> : null}
      {found.error ? <ErrorBanner message={found.error} onRetry={found.reload} /> : null}
      {found.data?.length === 0 ? (
        <EmptyState
          icon="🎓"
          title="Nothing here yet"
          body="Be the first: teach something you are good at."
        />
      ) : null}
      {found.data?.map((l) => (
        <ListingCard key={l.id} listing={l} onAsked={mine.reload} />
      ))}

      {mine.data?.listings.length ? <SectionTitle title="I teach" /> : null}
      {mine.data?.listings.map((l) => (
        <Card key={l.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {l.title}
            </Text>
            <Button
              title={l.status === 'active' ? 'Pause' : 'Resume'}
              size="sm"
              variant="ghost"
              onPress={async () => {
                await api.setSkillStatus(l.id, l.status === 'active' ? 'paused' : 'active');
                mine.reload();
              }}
            />
          </Row>
          <Text variant="small" tone="muted">
            {EXCHANGE_LABEL[l.exchange]} · {l.status === 'active' ? 'Visible' : 'Paused'}
          </Text>
        </Card>
      ))}
      {past.length ? <SectionTitle title="Done" /> : null}
      {past.map((s) => (
        <SessionCard key={s.id} s={s} onChange={mine.reload} />
      ))}
    </Screen>
  );
}
