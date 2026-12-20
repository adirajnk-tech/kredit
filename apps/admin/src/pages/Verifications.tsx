import { useState } from 'react';
import { Badge, Button, Card, Empty, Loading, Notice, ReasonDialog } from '../components/ui';
import { api, type Staff, type VerificationItem } from '../lib/api';
import { dateTime, humanize } from '../lib/format';
import { useLoad } from '../lib/use-load';

const KIND_HELP: Record<string, string> = {
  selfie:
    'Live selfie. Check it is a real person, face clearly visible, and matches the profile photo.',
  police: 'Police verification certificate. Check the name matches and it is from Goa Police.',
};

/** Selfie and police checks sent from the app, oldest first. */
export function Verifications({ staff }: { staff: Staff }) {
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ items: VerificationItem[] }>('/verifications'),
    'verifications',
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<VerificationItem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const canReview = staff.permissions.includes('verification.review');

  const approve = async (item: VerificationItem) => {
    setBusy(item.id);
    try {
      await api.post(`/verifications/${item.id}/review`, { approve: true });
      setNote(`${humanize(item.kind)} approved. The person has been told.`);
      await reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Verification</h1>
          <p className="muted">
            New workers can do 3 jobs, then need one check. We never store Aadhaar or ID numbers:
            only that a check passed.
          </p>
        </div>
      </header>
      {note ? <Notice tone="good">{note}</Notice> : null}
      <Card>
        {error ? <Notice tone="bad">{error}</Notice> : null}
        {loading && !data ? <Loading /> : null}
        {data && !data.items.length ? <Empty>No checks waiting. All caught up.</Empty> : null}
        {data?.items.length ? (
          <ul className="review-list">
            {data.items.map((v) => (
              <li key={v.id} className="review-item">
                {v.evidenceUrl ? (
                  <a href={v.evidenceUrl} target="_blank" rel="noreferrer noopener">
                    <img src={v.evidenceUrl} alt={`${humanize(v.kind)} sent for review`} />
                  </a>
                ) : (
                  <div className="review-placeholder">No photo</div>
                )}
                <div className="review-body">
                  <div className="badges">
                    <Badge tone="info">{humanize(v.kind)}</Badge>
                    <span className="muted small">sent {dateTime(v.submittedAt)}</span>
                  </div>
                  <p className="small">{KIND_HELP[v.kind] ?? ''}</p>
                  {v.reference ? (
                    <p className="small">
                      Certificate reference: <span className="mono">{v.reference}</span>
                    </p>
                  ) : null}
                  <a href={`#/users/${v.userId}`}>Open profile</a>
                  {canReview ? (
                    <div className="row-actions">
                      <Button small busy={busy === v.id} onClick={() => approve(v)}>
                        Approve
                      </Button>
                      <Button small variant="secondary" onClick={() => setRejecting(v)}>
                        Ask to retry
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
      {rejecting ? (
        <ReasonDialog
          title="Ask them to try again"
          description="They will see this message in the app, so write it kindly and say what to fix (for example: face not visible, too dark)."
          confirmLabel="Send"
          onConfirm={async (reason) => {
            await api.post(`/verifications/${rejecting.id}/review`, {
              approve: false,
              note: reason,
            });
            setNote('Sent back with your note.');
            await reload();
          }}
          onClose={() => setRejecting(null)}
        />
      ) : null}
    </>
  );
}
