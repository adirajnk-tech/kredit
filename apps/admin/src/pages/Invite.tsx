import QRCode from 'qrcode';
import { type FormEvent, useEffect, useState } from 'react';
import { Button, Field, Loading, Notice } from '../components/ui';
import { api, type LoginResult, session } from '../lib/api';
import { navigate } from '../lib/router';

interface InviteInfo {
  email: string;
  role: string;
  expiresAt: string;
  totpSecret: string;
  otpauthUri: string;
}

/** Accepting an invite: scan the authenticator QR, choose a password, confirm with a code. */
export function Invite({
  token,
  onSignedIn,
}: {
  token: string;
  onSignedIn: (r: LoginResult) => void;
}) {
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<InviteInfo>(`/invites/${token}`)
      .then(async (i) => {
        setInfo(i);
        setQr(await QRCode.toDataURL(i.otpauthUri, { margin: 1, width: 200 }));
      })
      .catch(() =>
        setLoadError(
          'This invite link has expired, was already used, or was cancelled. Ask an owner for a new one.',
        ),
      );
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('The two passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<LoginResult>(`/invites/${token}/accept`, {
        name,
        password,
        totpCode: code,
      });
      session.set(result.token);
      navigate('/');
      onSignedIn(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work');
      setBusy(false);
    }
  };

  if (loadError)
    return (
      <main className="auth">
        <div className="auth-card">
          <h1>Invite not valid</h1>
          <Notice tone="warn">{loadError}</Notice>
          <Button variant="secondary" onClick={() => navigate('/')}>
            Go to sign in
          </Button>
        </div>
      </main>
    );
  if (!info) return <Loading />;

  return (
    <main className="auth">
      <form className="auth-card auth-wide" onSubmit={submit}>
        <h1>Join the KREDIT admin team</h1>
        <p className="muted">
          Invite for <strong>{info.email}</strong> as <strong>{info.role}</strong>. This link works
          once.
        </p>
        <ol className="steps">
          <li>
            <strong>Add KREDIT to an authenticator app</strong> (Google Authenticator, Microsoft
            Authenticator, Aegis or 2FAS). Scan this code, or type the key.
            <div className="qr-row">
              {qr ? <img src={qr} width={200} height={200} alt="Authenticator QR code" /> : null}
              <code className="secret">{info.totpSecret.replace(/(.{4})/g, '$1 ').trim()}</code>
            </div>
          </li>
          <li>
            <strong>Choose your name and a password</strong> of at least 12 characters. A short
            sentence works well.
          </li>
          <li>
            <strong>Type the 6-digit code</strong> your authenticator shows now.
          </li>
        </ol>
        <Field label="Your name">
          {(id) => (
            <input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              required
              autoComplete="name"
            />
          )}
        </Field>
        <Field
          label="Password"
          hint="At least 12 characters. Do not reuse a password from another site."
        >
          {(id) => (
            <input
              id={id}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={12}
              required
              autoComplete="new-password"
            />
          )}
        </Field>
        <Field label="Password again">
          {(id) => (
            <input
              id={id}
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
            />
          )}
        </Field>
        <Field label="6-digit code">
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              required
              autoComplete="one-time-code"
            />
          )}
        </Field>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <Button type="submit" busy={busy}>
          Create my account
        </Button>
      </form>
    </main>
  );
}
