import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Loading,
  Notice,
  ReasonDialog,
  Stat,
  severityTone,
  statusTone,
} from '../components/ui';
import { api, type UserDetail as Data, type Staff, type VerificationSummary } from '../lib/api';
import { date, dateTime, humanize, rupees } from '../lib/format';
import { useLoad } from '../lib/use-load';

const CHECK_LABELS: Record<string, string> = {
  id_seen: 'ID seen in person',
  host_property: 'Host property visited',
  host_verified: 'Verified host',
};
const checkLabel = (k: string) => CHECK_LABELS[k] ?? humanize(k);

type Action =
  | 'unmask-phone'
  | 'unmask-email'
  | 'unmask-upi'
  | 'freeze'
  | 'unfreeze'
  | 'suspend'
  | 'reactivate'
  | 'karma'
  | 'id_seen'
  | 'host_property';

export function UserDetail({ id, staff }: { id: string; staff: Staff }) {
  const { data, error, loading, reload } = useLoad(() => api.get<Data>(`/users/${id}`), id);
  const verification = useLoad(
    () => api.get<VerificationSummary>(`/users/${id}/verifications`),
    `v-${id}`,
  );
  const [action, setAction] = useState<Action | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string | null>>({});
  const [points, setPoints] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const can = (p: string) => staff.permissions.includes(p);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (loading && !data) return <Loading />;
  if (!data) return null;
  const { user, worker, karma, passport, risk } = data;

  const unmask = (field: 'phone' | 'email' | 'upi') => async (reason: string) => {
    const res = await api.post<{ value: string | null }>(`/users/${id}/unmask`, { field, reason });
    setRevealed((r) => ({ ...r, [field]: res.value }));
  };
  const done = (message: string) => async () => {
    setNote(message);
    await reload();
  };

  const toggleLeader = async () => {
    await api.post(`/users/${id}/leader`, { leader: !user.roles.includes('leader') });
    await done(user.roles.includes('leader') ? 'Leader role removed' : 'Now a community leader')();
  };

  return (
    <>
      <header className="page-head">
        <div>
          <a href="#/users" className="back">
            ← People
          </a>
          <h1>{user.displayName ?? 'No name yet'}</h1>
          <p className="muted">
            {user.roles.join(' · ')} · {user.area ?? 'area not set'} · joined {date(user.createdAt)}
          </p>
        </div>
        <div className="badges">
          <Badge tone={statusTone(user.status)}>{user.status}</Badge>
          {user.karmaFrozen ? <Badge tone="warn">Karma frozen</Badge> : null}
          <Badge tone={risk.tier === 'hold' ? 'bad' : risk.tier === 'watch' ? 'warn' : 'good'}>
            Risk: {risk.tier}
          </Badge>
        </div>
      </header>
      {note ? <Notice tone="good">{note}</Notice> : null}

      <div className="stats stats-4">
        <Stat
          label="Karma (30 days)"
          value={karma ? karma.score : '—'}
          hint={karma ? humanize(karma.band) : undefined}
          tone="brand"
        />
        <Stat
          label="Paid jobs (lifetime)"
          value={passport?.lifetimePaidJobs ?? 0}
          hint={passport ? rupees(passport.lifetimeEarnedPaise) : undefined}
        />
        <Stat
          label="Rating"
          value={passport?.averageStars ? `${passport.averageStars.toFixed(1)}★` : '—'}
          hint={passport ? `${passport.ratingsCount} ratings` : undefined}
        />
        <Stat
          label="Risk score"
          value={risk.score}
          hint={`${risk.flags.filter((f) => f.status === 'open').length} open flags`}
          tone={risk.tier === 'hold' ? 'bad' : undefined}
        />
      </div>

      <div className="grid-2">
        <Card title="Contact (masked)">
          <dl className="kv">
            {(['phone', 'email', 'upi'] as const).map((field) => {
              const masked =
                field === 'phone'
                  ? user.phone
                  : field === 'email'
                    ? user.email
                    : (worker?.upiVpa ?? null);
              const shown = revealed[field];
              return (
                <div key={field}>
                  <dt>{field === 'upi' ? 'UPI ID' : humanize(field)}</dt>
                  <dd>
                    <span className="mono">
                      {shown !== undefined ? (shown ?? '—') : (masked ?? '—')}
                    </span>
                    {masked && shown === undefined && can('users.unmask') ? (
                      <button
                        type="button"
                        className="link"
                        onClick={() => setAction(`unmask-${field}`)}
                      >
                        Show
                      </button>
                    ) : null}
                  </dd>
                </div>
              );
            })}
            <div>
              <dt>Language</dt>
              <dd>{user.language}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Actions">
          <div className="actions">
            {can('users.moderate') ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setAction(user.karmaFrozen ? 'unfreeze' : 'freeze')}
                >
                  {user.karmaFrozen ? 'Unfreeze Karma' : 'Freeze Karma'}
                </Button>
                <Button
                  variant={user.status === 'suspended' ? 'secondary' : 'danger'}
                  onClick={() => setAction(user.status === 'suspended' ? 'reactivate' : 'suspend')}
                >
                  {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                </Button>
              </>
            ) : null}
            {can('users.grant_leader') ? (
              <Button variant="secondary" onClick={toggleLeader}>
                {user.roles.includes('leader') ? 'Remove leader role' : 'Make community leader'}
              </Button>
            ) : null}
            {can('karma.adjust') ? (
              <Button variant="secondary" onClick={() => setAction('karma')}>
                Correct Karma
              </Button>
            ) : null}
            {!can('users.moderate') ? <p className="muted">Your role can view only.</p> : null}
          </div>
        </Card>

        {worker ? (
          <Card title="Work profile">
            <dl className="kv">
              <div>
                <dt>Skills</dt>
                <dd>{worker.skills.map(humanize).join(', ') || '—'}</dd>
              </div>
              <div>
                <dt>Available</dt>
                <dd>{worker.isAvailable ? 'Yes' : 'No'}</dd>
              </div>
              <div>
                <dt>Travels up to</dt>
                <dd>{worker.radiusKm} km</dd>
              </div>
              <div>
                <dt>Experience</dt>
                <dd>{worker.yearsExperience != null ? `${worker.yearsExperience} years` : '—'}</dd>
              </div>
            </dl>
          </Card>
        ) : null}

        <Card title="Verification">
          {verification.data ? (
            <>
              <p>
                <strong>Level {verification.data.level}</strong>{' '}
                {verification.data.badges.map((b) => (
                  <Badge key={b} tone="good">
                    {checkLabel(b)}
                  </Badge>
                ))}
              </p>
              <ul className="list">
                {verification.data.checks.map((c) => (
                  <li key={c.id}>
                    {checkLabel(c.kind)} <Badge tone={statusTone(c.status)}>{c.status}</Badge>{' '}
                    <span className="muted small">
                      {date(c.createdAt)}
                      {c.expiresAt ? ` · valid until ${date(c.expiresAt)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Loading />
          )}
          {can('verification.review') ? (
            <div className="actions">
              <Button variant="secondary" onClick={() => setAction('id_seen')}>
                Saw ID in person
              </Button>
              <Button variant="secondary" onClick={() => setAction('host_property')}>
                Visited host property
              </Button>
            </div>
          ) : null}
        </Card>

        <Card title="Consents">
          {data.consents.length ? (
            <ul className="list">
              {data.consents.map((c) => (
                <li key={c.purpose}>
                  <strong>{humanize(c.purpose)}</strong>{' '}
                  {c.granted ? (
                    <Badge tone="good">given</Badge>
                  ) : (
                    <Badge tone="neutral">withdrawn</Badge>
                  )}{' '}
                  <span className="muted small">
                    v{c.version} · {date(c.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No consent records.</p>
          )}
        </Card>
      </div>

      <Card title="Risk flags">
        {risk.flags.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Rule</th>
                <th>Severity</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {risk.flags.map((f) => (
                <tr key={f.id}>
                  <td>{humanize(f.rule)}</td>
                  <td>
                    <Badge tone={severityTone(f.severity)}>{f.severity}</Badge>
                  </td>
                  <td>{f.status}</td>
                  <td>{dateTime(f.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No flags. Nothing suspicious so far.</p>
        )}
      </Card>

      <div className="grid-2">
        <Card title="Jobs">
          {data.tasks.length ? (
            <table className="table">
              <tbody>
                {data.tasks.map((t) => (
                  <tr key={t.id}>
                    <td>{t.title}</td>
                    <td>{t.role === 'customer' ? 'Hired' : 'Worked'}</td>
                    <td>
                      <Badge>{humanize(t.status)}</Badge>
                    </td>
                    <td>{rupees(t.budgetPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">No jobs yet.</p>
          )}
        </Card>
        <Card title="Karma history (30 days)">
          {karma?.events.length ? (
            <ul className="list">
              {karma.events.map((e) => (
                <li key={e.id}>
                  <Badge tone={e.points >= 0 ? 'good' : 'bad'}>
                    {e.points >= 0 ? '+' : ''}
                    {Math.round(e.points * 10) / 10}
                  </Badge>{' '}
                  {e.reason} <span className="muted small">{dateTime(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No Karma events in the last 30 days.</p>
          )}
        </Card>
      </div>

      {action?.startsWith('unmask-') ? (
        <ReasonDialog
          title={`Show full ${action === 'unmask-upi' ? 'UPI ID' : action.slice(7)}`}
          description="This is recorded in the audit log with your name and reason."
          confirmLabel="Show"
          onConfirm={unmask(action.slice(7) as 'phone' | 'email' | 'upi')}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'freeze' || action === 'unfreeze' ? (
        <ReasonDialog
          title={action === 'freeze' ? 'Freeze Karma' : 'Unfreeze Karma'}
          description={
            action === 'freeze'
              ? 'They stay signed in, but are hidden from matching and their Karma stops changing.'
              : 'They will show in matching again.'
          }
          confirmLabel={action === 'freeze' ? 'Freeze' : 'Unfreeze'}
          onConfirm={async (reason) => {
            await api.post(`/users/${id}/karma-freeze`, { frozen: action === 'freeze', reason });
            await done(action === 'freeze' ? 'Karma frozen' : 'Karma unfrozen')();
          }}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'suspend' || action === 'reactivate' ? (
        <ReasonDialog
          title={action === 'suspend' ? 'Suspend this account' : 'Reactivate this account'}
          description={
            action === 'suspend'
              ? 'They are signed out everywhere and cannot use KREDIT until reactivated. They can appeal through Support.'
              : 'They can sign in again.'
          }
          confirmLabel={action === 'suspend' ? 'Suspend' : 'Reactivate'}
          danger={action === 'suspend'}
          onConfirm={async (reason) => {
            await api.post(`/users/${id}/status`, {
              status: action === 'suspend' ? 'suspended' : 'active',
              reason,
            });
            await done(action === 'suspend' ? 'Account suspended' : 'Account reactivated')();
          }}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'id_seen' || action === 'host_property' ? (
        <ReasonDialog
          title={action === 'id_seen' ? 'Record ID seen in person' : 'Record host property visit'}
          description="Write where and when you checked. Never write the Aadhaar, PAN or voter ID number: the server refuses it."
          confirmLabel="Save check"
          onConfirm={async (reason) => {
            await api.post(`/users/${id}/verifications`, { kind: action, note: reason });
            await verification.reload();
            setNote('Check recorded');
          }}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'karma' ? (
        <ReasonDialog
          title="Correct Karma"
          description="Adds a manual entry to their Karma history, visible to them as a correction. Use only to fix a mistake."
          confirmLabel="Save correction"
          extra={
            <Field label="Points (between -200 and 200)">
              {(fid) => (
                <input
                  id={fid}
                  type="number"
                  min={-200}
                  max={200}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                />
              )}
            </Field>
          }
          onConfirm={async (reason) => {
            await api.post(`/users/${id}/karma-adjustments`, { points, reason });
            await done('Karma corrected')();
          }}
          onClose={() => setAction(null)}
        />
      ) : null}
    </>
  );
}
