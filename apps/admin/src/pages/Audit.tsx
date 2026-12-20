import { useState } from 'react';
import { Button, Card, Empty, Loading, Notice } from '../components/ui';
import { type AuditRow, api } from '../lib/api';
import { dateTime, humanize } from '../lib/format';
import { useLoad } from '../lib/use-load';

export function Audit() {
  const [before, setBefore] = useState<string | null>(null);
  const { data, error, loading } = useLoad(
    () =>
      api.get<{ items: AuditRow[] }>(
        `/audit?limit=100${before ? `&before=${encodeURIComponent(before)}` : ''}`,
      ),
    before ?? 'latest',
  );
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Audit log</h1>
          <p className="muted">
            Every admin action and sign-in. Nobody can edit or delete it. Kept for at least 1 year.
          </p>
        </div>
      </header>
      <Card>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        {loading && !data ? <Loading /> : null}
        {data && !data.items.length ? <Empty>No entries.</Empty> : null}
        {data?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>On</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td>{dateTime(a.createdAt)}</td>
                  <td>{a.staffName ?? (a.actorId ? 'App user' : 'System')}</td>
                  <td>{humanize(a.action)}</td>
                  <td>
                    {a.targetType === 'user' ? (
                      <a href={`#/users/${a.targetId}`}>Person</a>
                    ) : (
                      humanize(a.targetType)
                    )}
                  </td>
                  <td className="wrap small">
                    {Object.entries(a.details)
                      .map(
                        ([k, v]) =>
                          `${humanize(k)}: ${typeof v === 'string' ? v : JSON.stringify(v)}`,
                      )
                      .join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {data && data.items.length === 100 ? (
          <Button
            variant="secondary"
            onClick={() => setBefore(data.items[data.items.length - 1]!.createdAt)}
          >
            Older entries
          </Button>
        ) : null}
      </Card>
    </>
  );
}
