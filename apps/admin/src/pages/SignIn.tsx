import { type FormEvent, useState } from 'react';
import { Button, Field, Notice } from '../components/ui';
import { api, type LoginResult, session } from '../lib/api';

export function SignIn({ onSignedIn }: { onSignedIn: (r: LoginResult) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<LoginResult>('/auth/login', {
        email,
        password,
        totpCode: code,
      });
      session.set(result.token);
      onSignedIn(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-brand">
          <img src="./favicon.png" alt="" width={40} height={40} />
          <div>
            <h1>KREDIT Admin</h1>
            <p className="muted">For the KREDIT team only. Accounts are by invitation.</p>
          </div>
        </div>
        <Field label="Work email">
          {(id) => (
            <input
              id={id}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          )}
        </Field>
        <Field label="Password">
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}
        </Field>
        <Field label="6-digit code from your authenticator app">
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              required
            />
          )}
        </Field>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <Button type="submit" busy={busy}>
          Sign in
        </Button>
        <p className="muted small">
          Lost your phone? Ask an owner to send you a new invite. There is no self sign-up.
        </p>
      </form>
    </main>
  );
}
