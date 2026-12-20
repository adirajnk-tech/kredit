import type { ReactNode } from 'react';
import type { Staff } from '../lib/api';

const NAV: { path: string; label: string; icon: string; permission: string }[] = [
  { path: '', label: 'Dashboard', icon: '📊', permission: 'dashboard.read' },
  { path: 'users', label: 'People', icon: '👥', permission: 'users.read' },
  { path: 'verifications', label: 'Verification', icon: '🪪', permission: 'verification.review' },
  { path: 'flags', label: 'Risk flags', icon: '🚩', permission: 'users.read' },
  { path: 'community', label: 'Community', icon: '🤝', permission: 'users.read' },
  { path: 'disputes', label: 'Disputes', icon: '⚖️', permission: 'disputes.read' },
  { path: 'tickets', label: 'Support & data requests', icon: '💬', permission: 'tickets.read' },
  { path: 'team', label: 'Team', icon: '🔑', permission: 'team.manage' },
  { path: 'audit', label: 'Audit log', icon: '📜', permission: 'audit.read' },
];

export function Layout({
  staff,
  current,
  onSignOut,
  children,
}: {
  staff: Staff;
  current: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const items = NAV.filter((n) => staff.permissions.includes(n.permission));
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="./favicon.png" alt="" width={32} height={32} />
          <div>
            <strong>KREDIT</strong>
            <span>Admin · Goa pilot</span>
          </div>
        </div>
        <nav aria-label="Main">
          <ul>
            {items.map((n) => (
              <li key={n.path}>
                <a href={`#/${n.path}`} aria-current={current === n.path ? 'page' : undefined}>
                  <span aria-hidden>{n.icon}</span> {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="me">
          <div>
            <strong>{staff.name}</strong>
            <span>
              {staff.email} · {staff.role}
            </span>
          </div>
          <button type="button" className="link" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
