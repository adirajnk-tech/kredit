import { useState } from 'react';
import { Badge, Button, Card, Empty, Loading, Notice, severityTone } from '../components/ui';
import { api, type Flag, type Staff } from '../lib/api';
import { dateTime, humanize } from '../lib/format';
import { useLoad } from '../lib/use-load';

const RULE_HELP: Record<string, string> = {
  impossible_travel: 'GPS jumped further than anyone could travel in that time.',
  mock_location: 'The phone reported a fake GPS app.',
  start_far_from_task: 'The job was started far from where it was posted.',
  job_too_fast: 'The job was finished much faster than normal.',
  collusion_ring: 'A small group keeps hiring each other to farm Karma.',
  repeat_pair: 'The same two people keep paying each other.',
  shared_device: 'Two accounts used the same phone.',
  scam_language:
    'Asked for an advance fee, deposit or OTP in chat. The other person saw a warning.',
  volume_spike: 'Many more paid jobs in a day than this person usually does.',
};

export function Flags({ staff }: { staff: Staff }) {
  const [status, setStatus] = useState<'open' | 'dismissed' | 'actioned'>('open');
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ items: Flag[] }>(`/flags?status=${status}&limit=200`),
    status,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const canReview = staff.permissions.includes('flags.review');

  const review = async (id: string, next: 'dismissed' | 'actioned') => {
    setBusy(id);
    try {
      await api.post(`/flags/${id}/review`, { status: next });
      await reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Risk flags</h1>
          <p className="muted">
            Raised automatically by the fraud rules. High severity puts the person on hold until
            reviewed.
          </p>
        </div>
        <div className="tabs" role="tablist">
          {(['open', 'actioned', 'dismissed'] as const).map((s) => (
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
        {data && !data.items.length ? (
          <Empty>{status === 'open' ? 'No open flags. Nice and quiet.' : 'Nothing here.'}</Empty>
        ) : null}
        {data?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>What happened</th>
                <th>Severity</th>
                <th>Person</th>
                <th>When</th>
                {status === 'open' && canReview ? <th aria-label="Actions" /> : null}
              </tr>
            </thead>
            <tbody>
              {data.items.map((f) => (
                <tr key={f.id}>
                  <td>
                    <strong>{humanize(f.rule)}</strong>
                    <div className="muted small">{RULE_HELP[f.rule] ?? ''}</div>
                  </td>
                  <td>
                    <Badge tone={severityTone(f.severity)}>{f.severity}</Badge>
                  </td>
                  <td>
                    <a href={`#/users/${f.userId}`}>Open profile</a>
                  </td>
                  <td>{dateTime(f.createdAt)}</td>
                  {status === 'open' && canReview ? (
                    <td className="row-actions">
                      <Button
                        small
                        variant="secondary"
                        busy={busy === f.id}
                        onClick={() => review(f.id, 'dismissed')}
                      >
                        Dismiss
                      </Button>
                      <Button
                        small
                        variant="danger"
                        busy={busy === f.id}
                        onClick={() => review(f.id, 'actioned')}
                      >
                        Confirm
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
    </>
  );
}
