import { api } from '@/api';
import {
  Card,
  ErrorBanner,
  KeyValue,
  Loading,
  Meter,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { categoryIcon, categoryName, useCategories } from '@/lib/categories';
import { rupees, shortDate } from '@/lib/format';
import { useAsync } from '@/state/use-async';

/** The lifetime record that stays with the worker even when the 30-day Karma moves. */
export default function PassportScreen() {
  const categories = useCategories();
  const passport = useAsync(() => api.getPassport(), []);
  if (passport.loading && !passport.data) return <Loading />;
  if (!passport.data)
    return (
      <Screen>
        <ErrorBanner message={passport.error ?? 'Not found'} onRetry={passport.reload} />
      </Screen>
    );
  const p = passport.data;
  const maxJobs = Math.max(1, ...p.categories.map((c) => c.jobs));
  return (
    <Screen>
      <Card tone="brand">
        <Text variant="title">Your Work Passport</Text>
        <Text tone="soft">
          A lifetime record of verified, paid work. It is yours, wherever you go.
        </Text>
      </Card>
      <Card>
        <KeyValue label="Member since" value={shortDate(p.memberSince)} />
        <KeyValue label="Verified paid jobs" value={String(p.lifetimePaidJobs)} />
        <KeyValue label="Paid jobs this week" value={String(p.paidJobsLast7d)} />
        <KeyValue label="Total earned through KREDIT" value={rupees(p.lifetimeEarnedPaise)} />
        <KeyValue
          label="Average rating"
          value={
            p.averageStars ? `${p.averageStars.toFixed(1)} ★ (${p.ratingsCount})` : 'No ratings yet'
          }
        />
        <KeyValue label="Disputes lost" value={String(p.disputesLost)} />
        {p.firstJobAt ? <KeyValue label="First paid job" value={shortDate(p.firstJobAt)} /> : null}
      </Card>
      <SectionTitle title="Skills proven by paid jobs" />
      <Card>
        {p.categories.length === 0 ? (
          <Text tone="soft">Your skills appear here after your first paid job.</Text>
        ) : null}
        {p.categories.map((c) => (
          <Row key={c.slug} gap={space.sm} style={{ paddingVertical: space.xs }}>
            <Text style={{ width: 28 }}>
              {categoryIcon(categories.find((x) => x.slug === c.slug))}
            </Text>
            <Text style={{ width: 130 }} numberOfLines={1}>
              {categoryName(categories, c.slug)}
            </Text>
            <Meter value={c.jobs / maxJobs} />
            <Text variant="bodyStrong" style={{ width: 36, textAlign: 'right' }}>
              {c.jobs}
            </Text>
          </Row>
        ))}
      </Card>
      <Text variant="small" tone="muted">
        Earnings are only those recorded through KREDIT and confirmed by you. KREDIT does not share
        your Passport with lenders without your clear consent.
      </Text>
    </Screen>
  );
}
