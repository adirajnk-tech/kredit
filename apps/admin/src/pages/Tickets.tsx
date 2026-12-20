import { type FormEvent, useState } from 'react';
import { Badge, Button, Card, Empty, Field, Loading, Notice, statusTone } from '../components/ui';
import { api, type Staff, type Ticket } from '../lib/api';
import { dateTime, humanize, relative } from '../lib/format';
import { navigate } from '../lib/router';
import { useLoad } from '../lib/use-load';

const KINDS = [
  'help',
  'safety',
  'grievance',
  'data_access',
  'data_correction',
  'data_erasure',
  'consent_withdrawal',
];
const kindTone = (k: string) =>
  k === 'safety'
    ? 'bad'
    : k.startsWith('data') || k === 'consent_withdrawal'
      ? 'info'
      : k === 'grievance'
        ? 'warn'
        : 'neutral';

export function Tickets() {
  const [status, setStatus] = useState<'open' | 'waiting_on_user' | 'resolved'>('open');
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ items: Ticket[] }>(`/tickets?status=${status}`),
    status,
  );
  const [logging, setLogging] = useState(false);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Support & data requests</h1>
          <p className="muted">
            Soonest due first. Safety within 24 hours, help within 3 days, grievances and data
            requests within 30 days.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setLogging((v) => !v)}>
          {logging ? 'Close' : 'Log a WhatsApp or phone request'}
        </Button>
      </header>
      {logging ? (
        <LogTicket
          onDone={() => {
            setLogging(false);
            void reload();
          }}
        />
      ) : null}
      <div className="tabs" role="tablist">
        {(['open', 'waiting_on_user', 'resolved'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
          >
            {humanize(s)}
          </button>
        ))}
      </div>
      <Card>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        {loading && !data ? <Loading /> : null}
        {data && !data.items.length ? <Empty>Nothing here.</Empty> : null}
        {data?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Type</th>
                <th>Subject</th>
                <th>From</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => {
                const overdue = t.status !== 'resolved' && new Date(t.dueAt).getTime() < Date.now();
                return (
                  <tr key={t.id} className="clickable" onClick={() => navigate(`/tickets/${t.id}`)}>
                    <td className="mono">
                      <a href={`#/tickets/${t.id}`}>{t.reference}</a>
                    </td>
                    <td>
                      <Badge tone={kindTone(t.kind)}>{humanize(t.kind)}</Badge>
                    </td>
                    <td>{t.subject}</td>
                    <td>{humanize(t.channel)}</td>
                    <td>
                      {t.status === 'resolved' ? (
                        dateTime(t.resolvedAt)
                      ) : (
                        <span className={overdue ? 'text-bad' : ''}>{relative(t.dueAt)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </Card>
    </>
  );
}

function LogTicket({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({
    channel: 'whatsapp',
    kind: 'help',
    subject: '',
    body: '',
    contact: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/tickets', { ...form, contact: form.contact || undefined });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  };
  return (
    <Card title="Log a request">
      <form className="form-grid" onSubmit={submit}>
        <Field label="Came by">
          {(id) => (
            <select id={id} value={form.channel} onChange={set('channel')}>
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Phone call</option>
              <option value="email">Email</option>
              <option value="web">Website</option>
            </select>
          )}
        </Field>
        <Field label="Type">
          {(id) => (
            <select id={id} value={form.kind} onChange={set('kind')}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {humanize(k)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Subject">
          {(id) => (
            <input id={id} value={form.subject} onChange={set('subject')} minLength={3} required />
          )}
        </Field>
        <Field
          label="Their contact (optional)"
          hint="Phone or email, only if they have no KREDIT account."
        >
          {(id) => <input id={id} value={form.contact} onChange={set('contact')} />}
        </Field>
        <div className="span-2">
          <Field label="What they said">
            {(id) => (
              <textarea
                id={id}
                rows={3}
                value={form.body}
                onChange={set('body')}
                minLength={3}
                required
              />
            )}
          </Field>
        </div>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <div className="span-2">
          <Button type="submit" busy={busy}>
            Save request
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function TicketDetail({ id, staff }: { id: string; staff: Staff }) {
  const { data, error, loading, reload } = useLoad(() => api.get<Ticket>(`/tickets/${id}`), id);
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const canResolve = staff.permissions.includes('tickets.resolve');
  const canReply = staff.permissions.includes('tickets.reply');

  const send = async (status?: 'resolved') => {
    setBusy(true);
    setErr(null);
    try {
      await api.post(`/tickets/${id}/messages`, { body, internal, status });
      setBody('');
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not send');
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
          <a href="#/tickets" className="back">
            ← Support
          </a>
          <h1>
            {data.subject} <span className="muted mono">{data.reference}</span>
          </h1>
          <p className="muted">
            {humanize(data.kind)} · by {humanize(data.channel)} · opened {dateTime(data.createdAt)}{' '}
            · due {relative(data.dueAt)}
            {data.userId ? (
              <>
                {' · '}
                <a href={`#/users/${data.userId}`}>Open profile</a>
              </>
            ) : null}
            {data.contact ? ` · contact ${data.contact}` : null}
          </p>
        </div>
        <Badge tone={statusTone(data.status)}>{humanize(data.status)}</Badge>
      </header>
      {data.kind.startsWith('data_') ? (
        <Notice tone="info">
          Data request under the DPDP Act. Check identity first (the request came from their own
          signed-in account, or call them on the number on file). Erasure: personal data goes, but
          payment records and the audit log are kept for 1 year.
        </Notice>
      ) : null}
      <Card title="Conversation">
        <ol className="thread">
          {data.messages?.map((m) => (
            <li key={m.id} className={m.internal ? 'note' : m.staffId ? 'staff' : 'user'}>
              <div className="who">
                {m.internal ? 'Internal note' : m.staffId ? 'KREDIT' : 'Them'} ·{' '}
                <span className="muted">{dateTime(m.createdAt)}</span>
              </div>
              <p>{m.body}</p>
            </li>
          ))}
        </ol>
        {canReply && data.status !== 'resolved' ? (
          <div className="reply">
            <Field
              label={
                internal
                  ? 'Internal note (they will not see this)'
                  : 'Reply (they get a notification)'
              }
            >
              {(fid) => (
                <textarea
                  id={fid}
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              )}
            </Field>
            <label className="check">
              <input
                type="checkbox"
                checked={internal}
                onChange={(e) => setInternal(e.target.checked)}
              />{' '}
              Internal note
            </label>
            {err ? <Notice tone="bad">{err}</Notice> : null}
            <div className="actions">
              <Button busy={busy} disabled={!body.trim()} onClick={() => send()}>
                {internal ? 'Add note' : 'Send reply'}
              </Button>
              {canResolve && !internal ? (
                <Button
                  variant="secondary"
                  busy={busy}
                  disabled={!body.trim()}
                  onClick={() => send('resolved')}
                >
                  Send and resolve
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>
    </>
  );
}
