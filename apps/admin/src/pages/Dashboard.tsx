import { Bars, Card, Columns, Loading, Notice, Stat } from '../components/ui';
import { api, type Dashboard as Data } from '../lib/api';
import { dateTime, humanize, percent, rupees } from '../lib/format';
import { useLoad } from '../lib/use-load';

export function Dashboard() {
  const { data, error, loading, reload } = useLoad(() => api.get<Data>('/dashboard'), 'dashboard');
  if (error) return <Notice tone="bad">{error}</Notice>;
  if (loading && !data) return <Loading />;
  if (!data) return null;
  const { users, activity, trust } = data;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Goa pilot</h1>
          <p className="muted">
            Updated {dateTime(data.generatedAt)}. Money is UPI recorded and confirmed by workers.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void reload()}>
          Refresh
        </button>
      </header>

      <div className="stats">
        <Stat
          label="Active workers (30 days)"
          value={activity.activeWorkers30d}
          hint={`${users.workers} signed up`}
          tone="brand"
        />
        <Stat
          label="Active hosts (30 days)"
          value={activity.activeCustomers30d}
          hint={`${users.customers} signed up`}
        />
        <Stat
          label="Paid jobs (30 days)"
          value={activity.tasksPaid30d}
          hint={`${activity.tasksOpen} open now · ${activity.tasksInProgress} in progress`}
        />
        <Stat
          label="Earned by workers (30 days)"
          value={rupees(activity.paidPaise30d)}
          tone="good"
        />
        <Stat
          label="Repeat hire rate"
          value={percent(activity.repeatHireRate30d)}
          hint="Pairs who worked together again. Target 40%."
        />
        <Stat
          label="New people (7 days)"
          value={users.newLast7Days}
          hint={`${users.total} in total`}
        />
      </div>

      <div className="stats stats-4">
        <Stat
          label="Open risk flags"
          value={trust.openFlags}
          hint={`${trust.highFlags} high`}
          tone={trust.highFlags ? 'bad' : undefined}
        />
        <Stat
          label="Open disputes"
          value={trust.openDisputes}
          tone={trust.openDisputes ? 'warn' : undefined}
        />
        <Stat
          label="Support & data requests"
          value={trust.openTickets}
          hint={trust.overdueTickets ? `${trust.overdueTickets} overdue` : 'None overdue'}
          tone={trust.overdueTickets ? 'bad' : undefined}
        />
        <Stat
          label="Karma frozen"
          value={trust.frozenKarma}
          hint={`${users.suspended} suspended`}
        />
      </div>

      <div className="grid-2">
        <Card title="Sign-ups per day (30 days)">
          <Columns items={last30Days(data.generatedAt, data.signupsByDay)} />
        </Card>
        <Card title="Jobs by area (30 days)">
          <Bars
            items={data.jobsByArea.map((a) => ({ label: a.area, value: a.count }))}
            empty="No jobs yet."
          />
        </Card>
        <Card title="Jobs by category (30 days)">
          <Bars
            items={data.jobsByCategory.map((c) => ({
              label: humanize(c.category),
              value: c.count,
            }))}
            empty="No jobs yet."
          />
        </Card>
        <Card title="Daily routine">
          <ol className="routine">
            <li>Clear high risk flags first, then disputes (target: under 24 hours).</li>
            <li>Answer safety requests the same day. Data requests are due within 30 days.</li>
            <li>Every suspension needs a reason. People can appeal through Support.</li>
            <li>Unmask a phone number only when you must call someone, and say why.</li>
          </ol>
        </Card>
      </div>
    </>
  );
}

/** Fills days with no sign-ups so the chart always shows a full 30-day window. */
function last30Days(generatedAt: string, series: { day: string; count: number }[]) {
  const counts = new Map(series.map((d) => [d.day, d.count]));
  const end = new Date(generatedAt);
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(end.getTime() - (29 - i) * 86_400_000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
    return { label: day, value: counts.get(day) ?? 0 };
  });
}
