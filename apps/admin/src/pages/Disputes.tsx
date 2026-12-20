import { useState } from 'react';
import { Badge, Card, Empty, Field, Loading, Notice, ReasonDialog } from '../components/ui';
import { api, type Dispute, type Staff } from '../lib/api';
import { dateTime, humanize } from '../lib/format';
import { useLoad } from '../lib/use-load';

type Outcome = 'worker_at_fault' | 'customer_at_fault' | 'no_fault';
type TaskStatus = 'paid' | 'closed' | 'cancelled';

export function Disputes({ staff }: { staff: Staff }) {
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ items: Dispute[] }>(`/disputes?status=${status}&limit=200`),
    status,
  );
  const [resolving, setResolving] = useState<Dispute | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('no_fault');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('closed');
  const canResolve = staff.permissions.includes('disputes.resolve');

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Disputes</h1>
          <p className="muted">
            Hear both sides in the job chat before deciding. The person at fault loses Karma.
          </p>
        </div>
        <div className="tabs" role="tablist">
          {(['open', 'resolved'] as const).map((s) => (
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
      </header>
      <Card>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        {loading && !data ? <Loading /> : null}
        {data && !data.items.length ? <Empty>No {status} disputes.</Empty> : null}
        {data?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>What they said</th>
                <th>Raised by</th>
                <th>When</th>
                <th aria-label="Outcome or actions" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Badge tone={d.kind === 'safety' ? 'bad' : 'warn'}>{humanize(d.kind)}</Badge>
                  </td>
                  <td className="wrap">{d.description}</td>
                  <td>
                    <a href={`#/users/${d.raisedBy}`}>Profile</a>
                  </td>
                  <td>{dateTime(d.createdAt)}</td>
                  <td>
                    {d.status === 'open' && canResolve ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-small"
                        onClick={() => setResolving(d)}
                      >
                        Resolve
                      </button>
                    ) : d.outcome ? (
                      humanize(d.outcome)
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
      {resolving ? (
        <ReasonDialog
          title="Resolve dispute"
          description={resolving.description}
          confirmLabel="Resolve"
          extra={
            <>
              <Field label="Who was at fault?">
                {(id) => (
                  <select
                    id={id}
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as Outcome)}
                  >
                    <option value="no_fault">No one (misunderstanding)</option>
                    <option value="worker_at_fault">The worker</option>
                    <option value="customer_at_fault">The host</option>
                  </select>
                )}
              </Field>
              <Field label="What happens to the job?">
                {(id) => (
                  <select
                    id={id}
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                  >
                    <option value="closed">Close it</option>
                    <option value="paid">Mark as paid (rating continues)</option>
                    <option value="cancelled">Cancel it (payment rejected)</option>
                  </select>
                )}
              </Field>
            </>
          }
          onConfirm={async (note) => {
            await api.post(`/disputes/${resolving.id}/resolve`, { outcome, taskStatus, note });
            await reload();
          }}
          onClose={() => setResolving(null)}
        />
      ) : null}
    </>
  );
}
