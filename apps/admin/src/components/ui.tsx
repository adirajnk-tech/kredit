import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

type Tone = 'neutral' | 'brand' | 'good' | 'warn' | 'bad' | 'info';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Button({
  children,
  variant = 'primary',
  type = 'button',
  disabled,
  busy,
  onClick,
  small,
}: {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  type?: 'button' | 'submit';
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  onClick?: () => unknown;
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant}${small ? ' btn-small' : ''}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={onClick}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}

export function Card({
  title,
  actions,
  children,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      {title || actions ? (
        <header className="card-head">
          {title ? <h2>{title}</h2> : <span />}
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: Tone;
}) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

/** Horizontal bars, readable at a glance and accessible as a plain list. */
export function Bars({
  items,
  empty,
}: {
  items: { label: string; value: number }[];
  empty: string;
}) {
  if (!items.length) return <p className="muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="bars">
      {items.map((i) => (
        <li key={i.label}>
          <span className="bars-label">{i.label}</span>
          <span className="bars-track" aria-hidden>
            <span className="bars-fill" style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
          <span className="bars-value">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns for a daily series (for example sign-ups per day). */
export function Columns({ items }: { items: { label: string; value: number }[] }) {
  if (!items.some((i) => i.value > 0))
    return <p className="muted">No sign-ups in the last 30 days yet.</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div
      className="columns"
      role="img"
      aria-label={items.map((i) => `${i.label}: ${i.value}`).join(', ')}
    >
      {items.map((i) => (
        <div key={i.label} className="column" title={`${i.label}: ${i.value}`}>
          <span
            className="column-fill"
            style={{ height: i.value ? `${Math.max((i.value / max) * 100, 4)}%` : '2px' }}
          />
        </div>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Loading() {
  return <p className="muted loading">Loading…</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

/**
 * Asks for a reason before a sensitive action. The reason goes to the audit log, so every
 * suspension, unmask and Karma change can be explained later.
 */
export function ReasonDialog({
  title,
  description,
  confirmLabel,
  danger,
  extra,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  extra?: ReactNode;
  onConfirm: (reason: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work');
      setBusy(false);
    }
  };
  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        <p className="muted">{description}</p>
        {extra}
        <Field label="Reason (saved in the audit log)">
          {(id) => (
            <textarea
              id={id}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={3}
              maxLength={500}
              rows={3}
              required
            />
          )}
        </Field>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        <div className="dialog-actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={danger ? 'danger' : 'primary'}
            busy={busy}
            disabled={reason.trim().length < 3}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export const severityTone = (s: string): Tone =>
  s === 'high' ? 'bad' : s === 'medium' ? 'warn' : 'neutral';
export const statusTone = (s: string): Tone =>
  (({
    active: 'good',
    suspended: 'bad',
    deleted: 'neutral',
    disabled: 'bad',
    open: 'warn',
    resolved: 'good',
    waiting_on_user: 'info',
    pending: 'warn',
    approved: 'good',
    rejected: 'bad',
  })[s] as Tone) ?? 'neutral';
