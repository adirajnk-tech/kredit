import { type FormEvent, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Loading,
  Notice,
  ReasonDialog,
  statusTone,
} from '../components/ui';
import { api, type Staff, type StaffRole } from '../lib/api';
import { date, dateTime, relative } from '../lib/format';
import { useLoad } from '../lib/use-load';

const ROLE_HELP: Record<StaffRole, string> = {
  owner: 'Everything, including the team, Karma corrections and the audit log',
  ops: 'Verification, flags, disputes, suspensions and support',
  support: 'Read profiles (masked) and answer support requests',
  viewer: 'Dashboard only',
};

interface TeamData {
  members: Staff[];
  invites: { id: string; email: string; role: StaffRole; expiresAt: string }[];
}

export function Team({ staff }: { staff: Staff }) {
  const { data, error, loading, reload } = useLoad(() => api.get<TeamData>('/team'), 'team');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('ops');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<Staff | null>(null);
  const [copied, setCopied] = useState(false);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      const res = await api.post<{ url: string }>('/team/invites', { email, role });
      setLink(res.url);
      setEmail('');
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not invite');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (loading && !data) return <Loading />;
  if (!data) return null;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Team</h1>
          <p className="muted">
            Only invited people can get in. Every sign-in needs a password and an authenticator
            code.
          </p>
        </div>
      </header>
      <div className="grid-2">
        <Card title="Invite someone">
          <form onSubmit={invite}>
            <Field label="Their email">
              {(id) => (
                <input
                  id={id}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              )}
            </Field>
            <Field label="Role" hint={ROLE_HELP[role]}>
              {(id) => (
                <select id={id} value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
                  <option value="ops">Ops</option>
                  <option value="support">Support</option>
                  <option value="viewer">Viewer</option>
                  <option value="owner">Owner</option>
                </select>
              )}
            </Field>
            {formError ? <Notice tone="bad">{formError}</Notice> : null}
            <Button type="submit" busy={busy}>
              Create invite link
            </Button>
          </form>
          {link ? (
            <div className="invite-link">
              <Notice tone="good">
                Send this link to them privately (for example on WhatsApp). It works once and
                expires in 24 hours. It will not be shown again.
              </Notice>
              <code className="secret">{link}</code>
              <Button
                variant="secondary"
                small
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                }}
              >
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          ) : null}
        </Card>
        <Card title="Open invites">
          {data.invites.length ? (
            <ul className="list">
              {data.invites.map((i) => (
                <li key={i.id}>
                  <strong>{i.email}</strong> as {i.role}{' '}
                  <span className="muted small">expires {relative(i.expiresAt)}</span>{' '}
                  <button
                    type="button"
                    className="link"
                    onClick={async () => {
                      await api.del(`/team/invites/${i.id}`);
                      await reload();
                    }}
                  >
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No open invites.</p>
          )}
        </Card>
      </div>
      <Card title="Members">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th>Joined</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {data.members.map((m) => (
              <tr key={m.id}>
                <td>
                  <strong>{m.name}</strong>
                  <div className="muted small">{m.email}</div>
                </td>
                <td>
                  {m.id === staff.id ? (
                    m.role
                  ) : (
                    <select
                      aria-label={`Role for ${m.name}`}
                      value={m.role}
                      onChange={async (e) => {
                        await api.post(`/team/${m.id}/role`, { role: e.target.value });
                        await reload();
                      }}
                    >
                      <option value="owner">Owner</option>
                      <option value="ops">Ops</option>
                      <option value="support">Support</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  )}
                </td>
                <td>
                  <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                </td>
                <td>{dateTime(m.lastLoginAt)}</td>
                <td>{date(m.createdAt)}</td>
                <td>
                  {m.id !== staff.id ? (
                    m.status === 'active' ? (
                      <button type="button" className="link danger" onClick={() => setDisabling(m)}>
                        Disable
                      </button>
                    ) : (
                      <span className="muted small">Re-invite to restore</span>
                    )
                  ) : (
                    <span className="muted small">You</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {disabling ? (
        <ReasonDialog
          title={`Disable ${disabling.name}`}
          description="They are signed out at once and cannot sign in again. To bring them back, send a new invite."
          confirmLabel="Disable"
          danger
          onConfirm={async (reason) => {
            await api.post(`/team/${disabling.id}/status`, { status: 'disabled', reason });
            await reload();
          }}
          onClose={() => setDisabling(null)}
        />
      ) : null}
    </>
  );
}
