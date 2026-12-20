import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { Loading, Notice } from './components/ui';
import {
  API_URL,
  api,
  type LoginResult,
  type Staff,
  session,
  setSignedOutHandler,
} from './lib/api';
import { navigate, useRoute } from './lib/router';
import { Audit } from './pages/Audit';
import { Community } from './pages/Community';
import { Dashboard } from './pages/Dashboard';
import { Disputes } from './pages/Disputes';
import { Flags } from './pages/Flags';
import { Invite } from './pages/Invite';
import { SignIn } from './pages/SignIn';
import { Team } from './pages/Team';
import { TicketDetail, Tickets } from './pages/Tickets';
import { UserDetail } from './pages/UserDetail';
import { Users } from './pages/Users';
import { Verifications } from './pages/Verifications';

export function App() {
  const route = useRoute();
  const [staff, setStaff] = useState<Staff | null>(null);
  const [checking, setChecking] = useState(Boolean(session.get()));

  useEffect(() => {
    setSignedOutHandler(() => setStaff(null));
    if (!session.get()) return;
    api
      .get<Staff>('/me')
      .then(setStaff)
      .catch(() => session.clear())
      .finally(() => setChecking(false));
  }, []);

  const signedIn = (r: LoginResult) => setStaff(r.staff);
  const signOut = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    session.clear();
    setStaff(null);
    navigate('/');
  };

  if (route[0] === 'invite' && route[1]) return <Invite token={route[1]} onSignedIn={signedIn} />;
  if (checking) return <Loading />;
  if (!staff) return <SignIn onSignedIn={signedIn} />;

  const [section = '', id] = route;
  const page = (() => {
    switch (section) {
      case '':
        return <Dashboard />;
      case 'users':
        return id ? <UserDetail id={id} staff={staff} /> : <Users />;
      case 'verifications':
        return <Verifications staff={staff} />;
      case 'flags':
        return <Flags staff={staff} />;
      case 'community':
        return <Community staff={staff} />;
      case 'disputes':
        return <Disputes staff={staff} />;
      case 'tickets':
        return id ? <TicketDetail id={id} staff={staff} /> : <Tickets />;
      case 'team':
        return <Team staff={staff} />;
      case 'audit':
        return <Audit />;
      default:
        return <Notice tone="warn">This page does not exist.</Notice>;
    }
  })();

  return (
    <Layout staff={staff} current={section} onSignOut={signOut}>
      {page}
      <footer className="footer muted small">Connected to {API_URL}</footer>
    </Layout>
  );
}
