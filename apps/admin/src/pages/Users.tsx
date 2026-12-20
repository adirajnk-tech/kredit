import { type FormEvent, useState } from 'react';
import { Badge, Card, Empty, Loading, Notice, statusTone } from '../components/ui';
import { api, type UserRow } from '../lib/api';
import { date } from '../lib/format';
import { navigate } from '../lib/router';
import { useLoad } from '../lib/use-load';

export function Users() {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const { data, error, loading } = useLoad(
    () => api.get<{ items: UserRow[] }>(`/users?q=${encodeURIComponent(submitted)}&limit=50`),
    submitted,
  );
  const search = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(query.trim());
  };
  return (
    <>
      <header className="page-head">
        <div>
          <h1>People</h1>
          <p className="muted">Phone numbers and emails are masked. Open a profile to see more.</p>
        </div>
      </header>
      <search>
        <form className="search" onSubmit={search}>
          <input
            aria-label="Search people"
            placeholder="Name, phone number, email or user id"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>
      </search>
      <Card>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        {loading && !data ? <Loading /> : null}
        {data && !data.items.length ? <Empty>No one matches “{submitted}”.</Empty> : null}
        {data?.items.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Area</th>
                <th>Roles</th>
                <th>Status</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id} className="clickable" onClick={() => navigate(`/users/${u.id}`)}>
                  <td>
                    <a href={`#/users/${u.id}`}>{u.displayName ?? 'No name yet'}</a>
                  </td>
                  <td className="mono">{u.phone ?? '—'}</td>
                  <td>{u.area ?? '—'}</td>
                  <td>{u.roles.join(', ')}</td>
                  <td>
                    <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                    {u.karmaFrozen ? <Badge tone="warn">Karma frozen</Badge> : null}
                  </td>
                  <td>{date(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
    </>
  );
}
