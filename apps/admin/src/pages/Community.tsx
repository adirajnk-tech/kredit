import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Empty,
  Loading,
  Notice,
  ReasonDialog,
  Stat,
  statusTone,
} from '../components/ui';
import {
  api,
  type CommunityOverview,
  type ReportGroup,
  type ReportTarget,
  type Staff,
} from '../lib/api';
import { dateTime, humanize, relative } from '../lib/format';
import { useLoad } from '../lib/use-load';

const TARGET_LABEL: Record<ReportTarget, string> = {
  ride: 'Ride',
  skill: 'Skill listing',
  place: 'Place',
  place_review: 'Place review',
  user: 'Person',
};

const REASON_LABEL: Record<string, string> = {
  unsafe: 'Unsafe',
  scam: 'Scam or money request',
  fake: 'Fake',
  offensive: 'Rude or offensive',
  wrong_info: 'Wrong information',
  other: 'Other',
};

type Action = 'remove' | 'dismiss' | 'actioned';
type Pending =
  | { kind: 'report'; group: ReportGroup; action: Action }
  | { kind: 'hide'; what: 'skills' | 'places'; id: string; label: string };

const ACTION_COPY: Record<Action, { title: string; description: string; confirm: string }> = {
  remove: {
    title: 'Take this down',
    description:
      'Rides are cancelled (riders are told), skill listings and places are hidden, reviews are deleted. All reports about it are closed.',
    confirm: 'Take down',
  },
  dismiss: {
    title: 'Dismiss these reports',
    description:
      'Nothing changes for the person who posted it. Use this when the reports are wrong.',
    confirm: 'Dismiss',
  },
  actioned: {
    title: 'Mark as handled',
    description:
      'Use this after you acted another way, for example suspending the person from their page.',
    confirm: 'Mark handled',
  },
};

export function Community({ staff }: { staff: Staff }) {
  const canModerate = staff.permissions.includes('users.moderate');
  const overview = useLoad(() => api.get<CommunityOverview>('/community'), 'community');
  const reports = useLoad(
    () =>
      canModerate
        ? api.get<{ items: ReportGroup[] }>('/reports')
        : Promise.resolve({ items: [] as ReportGroup[] }),
    'reports',
  );
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const reloadAll = async () => {
    await Promise.all([overview.reload(), reports.reload()]);
  };

  const o = overview.data;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Community</h1>
          <p className="muted">
            Rides, skill exchange and place ratings, plus what people reported. Nothing is hidden
            automatically: you decide.
          </p>
        </div>
      </header>

      {overview.error ? <Notice tone="bad">{overview.error}</Notice> : null}
      {note ? <Notice tone="good">{note}</Notice> : null}
      {o ? (
        <div className="stats">
          <Stat
            label="Open reports"
            value={o.stats.openReports}
            tone={o.stats.openReports ? 'warn' : undefined}
          />
          <Stat
            label="Rides open now"
            value={o.stats.openRides}
            hint={`${o.stats.ridesSince} offered in ${o.windowDays} days`}
          />
          <Stat
            label="Active skill listings"
            value={o.stats.activeSkills}
            hint={`${o.stats.sessionsSince} requests in ${o.windowDays} days`}
          />
          <Stat
            label="Places listed"
            value={o.stats.places}
            hint={`${o.stats.reviewsSince} reviews in ${o.windowDays} days`}
          />
        </div>
      ) : overview.loading ? (
        <Loading />
      ) : null}

      {canModerate ? (
        <Card title="Reports to review">
          {reports.error ? <Notice tone="bad">{reports.error}</Notice> : null}
          {reports.loading && !reports.data ? <Loading /> : null}
          {reports.data && !reports.data.items.length ? (
            <Empty>No open reports. The community is behaving.</Empty>
          ) : null}
          {reports.data?.items.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>What was reported</th>
                  <th>Why</th>
                  <th>People</th>
                  <th>First report</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {reports.data.items.map((g) => (
                  <tr key={`${g.targetType}:${g.targetId}`}>
                    <td>
                      <Badge>{TARGET_LABEL[g.targetType]}</Badge> <strong>{g.target.label}</strong>
                      {g.target.ownerId ? (
                        <div className="small">
                          <a href={`#/users/${g.target.ownerId}`}>Open the poster’s profile</a>
                          {g.target.status !== 'active' && g.target.status !== 'open' ? (
                            <>
                              {' '}
                              <Badge tone={statusTone(g.target.status)}>
                                {humanize(g.target.status)}
                              </Badge>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                      {g.details.map((d) => (
                        <div key={d} className="muted small">
                          “{d}”
                        </div>
                      ))}
                    </td>
                    <td>
                      {g.reasons.map((r) => (
                        <div key={r.reason}>
                          {REASON_LABEL[r.reason] ?? r.reason}
                          {r.count > 1 ? ` × ${r.count}` : ''}
                        </div>
                      ))}
                    </td>
                    <td>
                      <Badge
                        tone={g.reporters >= 3 ? 'bad' : g.reporters === 2 ? 'warn' : 'neutral'}
                      >
                        {g.reporters}
                      </Badge>
                    </td>
                    <td title={dateTime(g.firstReportedAt)}>{relative(g.firstReportedAt)}</td>
                    <td className="row-actions">
                      {g.targetType !== 'user' && g.target.exists ? (
                        <Button
                          small
                          variant="danger"
                          onClick={() => setPending({ kind: 'report', group: g, action: 'remove' })}
                        >
                          Take down
                        </Button>
                      ) : null}
                      {g.targetType === 'user' ? (
                        <Button
                          small
                          variant="secondary"
                          onClick={() =>
                            setPending({ kind: 'report', group: g, action: 'actioned' })
                          }
                        >
                          Mark handled
                        </Button>
                      ) : null}
                      <Button
                        small
                        variant="ghost"
                        onClick={() => setPending({ kind: 'report', group: g, action: 'dismiss' })}
                      >
                        Dismiss
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </Card>
      ) : null}

      {o ? (
        <>
          <Card title="Newest rides">
            {o.rides.length ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Route</th>
                    <th>Driver</th>
                    <th>Leaves</th>
                    <th>Seats</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {o.rides.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.fromLabel} → {r.toLabel}
                      </td>
                      <td>
                        <a href={`#/users/${r.driverId}`}>{r.driverName ?? 'Driver'}</a>
                      </td>
                      <td>{dateTime(r.departAt)}</td>
                      <td>{r.seats}</td>
                      <td>
                        <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No rides yet.</Empty>
            )}
          </Card>

          <Card title="Newest skill listings">
            {o.skills.length ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Skill</th>
                    <th>By</th>
                    <th>Exchange</th>
                    <th>Status</th>
                    {canModerate ? <th aria-label="Actions" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {o.skills.map((s) => (
                    <tr key={s.id}>
                      <td>{s.title}</td>
                      <td>
                        <a href={`#/users/${s.userId}`}>{s.userName ?? 'Member'}</a>
                      </td>
                      <td>{humanize(s.exchange)}</td>
                      <td>
                        <Badge tone={statusTone(s.status)}>{humanize(s.status)}</Badge>
                      </td>
                      {canModerate ? (
                        <td className="row-actions">
                          {s.status === 'active' ? (
                            <Button
                              small
                              variant="secondary"
                              onClick={() =>
                                setPending({
                                  kind: 'hide',
                                  what: 'skills',
                                  id: s.id,
                                  label: s.title,
                                })
                              }
                            >
                              Hide
                            </Button>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No skill listings yet.</Empty>
            )}
          </Card>

          <Card title="Newest places">
            {o.places.length ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Place</th>
                    <th>Kind</th>
                    <th>Area</th>
                    <th>Reviews</th>
                    <th>Status</th>
                    {canModerate ? <th aria-label="Actions" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {o.places.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{humanize(p.kind)}</td>
                      <td>{p.area ?? '—'}</td>
                      <td>{p.reviews}</td>
                      <td>
                        <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
                      </td>
                      {canModerate ? (
                        <td className="row-actions">
                          {p.status === 'active' ? (
                            <Button
                              small
                              variant="secondary"
                              onClick={() =>
                                setPending({
                                  kind: 'hide',
                                  what: 'places',
                                  id: p.id,
                                  label: p.name,
                                })
                              }
                            >
                              Hide
                            </Button>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No places yet.</Empty>
            )}
          </Card>
        </>
      ) : null}

      {pending?.kind === 'report' ? (
        <ReasonDialog
          title={ACTION_COPY[pending.action].title}
          description={`${TARGET_LABEL[pending.group.targetType]}: ${pending.group.target.label}. ${ACTION_COPY[pending.action].description}`}
          confirmLabel={ACTION_COPY[pending.action].confirm}
          danger={pending.action === 'remove'}
          onConfirm={async (reason) => {
            const r = await api.post<{ resolved: number }>('/reports/resolve', {
              targetType: pending.group.targetType,
              targetId: pending.group.targetId,
              action: pending.action,
              note: reason,
            });
            setNote(`Done. ${r.resolved} report${r.resolved === 1 ? '' : 's'} closed.`);
            await reloadAll();
          }}
          onClose={() => setPending(null)}
        />
      ) : null}
      {pending?.kind === 'hide' ? (
        <ReasonDialog
          title={`Hide “${pending.label}”`}
          description="It disappears from the app for everyone. The poster is not told who asked."
          confirmLabel="Hide"
          danger
          onConfirm={async (reason) => {
            await api.post(`/${pending.what}/${pending.id}/hide`, { reason });
            setNote('Hidden.');
            await reloadAll();
          }}
          onClose={() => setPending(null)}
        />
      ) : null}
    </>
  );
}
