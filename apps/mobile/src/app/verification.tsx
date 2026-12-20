import { useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, type VerificationCheck } from '@/api';
import { SelfieCamera } from '@/components/SelfieCamera';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { shortDate } from '@/lib/format';
import { BADGE_LABEL } from '@/lib/verification';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

const STEPS = [
  { level: 1, title: 'Live selfie', body: 'Takes a minute. Our Goa team checks it within a day.' },
  {
    level: 2,
    title: 'ID seen in person',
    body: 'Show any government ID to a KREDIT volunteer at a camp. We never copy or store the number.',
  },
  {
    level: 3,
    title: 'Police verification',
    body: 'Get your certificate from Goa Police (citizen portal or your police station) and send a photo.',
  },
];

const STATUS: Record<
  VerificationCheck['status'],
  { label: string; tone: 'warning' | 'success' | 'danger' }
> = {
  pending: { label: 'Being checked', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Try again', tone: 'danger' },
};

export default function VerificationScreen() {
  const state = useAsync(() => api.getVerification(), [], { pollMs: 4000 });
  const toast = useToast();
  const [mode, setMode] = useState<'none' | 'selfie' | 'police'>('none');
  const [reference, setReference] = useState('');
  const [policePhoto, setPolicePhoto] = useState<string | null>(null);

  if (state.loading && !state.data) return <Loading />;
  if (state.error && !state.data)
    return <ErrorBanner message={state.error} onRetry={state.reload} />;
  const v = state.data!;
  const pending = (kind: VerificationCheck['kind']) =>
    v.checks.some((c) => c.kind === kind && c.status === 'pending');

  const sendSelfie = async (uri: string) => {
    try {
      const url = await api.uploadPhoto('verification', uri);
      await api.submitSelfie(url);
      toast('Selfie sent. We will let you know soon.', 'success');
      setMode('none');
      await state.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const sendPolice = async () => {
    if (!policePhoto) return;
    try {
      const url = await api.uploadPhoto('verification', policePhoto);
      await api.submitPoliceCertificate(url, reference);
      toast('Certificate sent for review', 'success');
      setMode('none');
      setPolicePhoto(null);
      await state.reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen>
      <Card tone="brand">
        <Text variant="caption" tone="brand">
          YOUR TRUST LEVEL
        </Text>
        <Text variant="title">Level {v.level} of 3</Text>
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          {v.badges.map((b) => (
            <Badge key={b} label={BADGE_LABEL[b]} tone="success" />
          ))}
        </Row>
        {v.jobsLeftBeforeCheck !== null ? (
          <Text variant="small" tone="soft" style={{ marginTop: space.sm }}>
            {v.jobsLeftBeforeCheck > 0
              ? `You can do ${v.jobsLeftBeforeCheck} more job${v.jobsLeftBeforeCheck === 1 ? '' : 's'} before you need one check. A selfie is the quickest.`
              : 'Add one check to keep taking jobs. A selfie is the quickest.'}
          </Text>
        ) : (
          <Text variant="small" tone="soft" style={{ marginTop: space.sm }}>
            Customers see your badges on your Karma card. Higher levels get picked more often.
          </Text>
        )}
      </Card>

      <SectionTitle title="Get verified" />
      {STEPS.map((s) => {
        const done = v.level >= s.level;
        return (
          <Card key={s.level} tone={done ? 'card' : 'card'}>
            <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
              <Text variant="heading" tone={done ? 'success' : 'muted'}>
                {done ? '✓' : s.level}
              </Text>
              <View style={{ flex: 1, gap: space.xs }}>
                <Text variant="bodyStrong">{s.title}</Text>
                <Text variant="small" tone="soft">
                  {s.body}
                </Text>
                {s.level === 1 && !done ? (
                  pending('selfie') ? (
                    <Badge label="Being checked" tone="warning" />
                  ) : mode === 'selfie' ? (
                    <SelfieCamera onPhoto={sendSelfie} />
                  ) : (
                    <Button title="Take a selfie" size="sm" onPress={() => setMode('selfie')} />
                  )
                ) : null}
                {s.level === 3 && !done ? (
                  pending('police') ? (
                    <Badge label="Being checked" tone="warning" />
                  ) : mode === 'police' ? (
                    <View style={{ gap: space.sm }}>
                      {policePhoto ? (
                        <Badge label="Photo ready" tone="success" />
                      ) : (
                        <SelfieCameraBack onPhoto={setPolicePhoto} />
                      )}
                      <Field
                        label="Certificate number (optional)"
                        value={reference}
                        onChangeText={setReference}
                        placeholder="As printed on the certificate"
                      />
                      <Text variant="small" tone="soft">
                        Do not type Aadhaar, PAN or voter ID numbers.
                      </Text>
                      <Button
                        title="Send for review"
                        onPress={sendPolice}
                        disabled={!policePhoto}
                      />
                    </View>
                  ) : (
                    <Button
                      title="Send certificate"
                      size="sm"
                      variant="secondary"
                      onPress={() => setMode('police')}
                    />
                  )
                ) : null}
              </View>
            </Row>
          </Card>
        );
      })}

      <Card tone="info">
        <Text variant="bodyStrong">🤝 Vouches</Text>
        <Text variant="small" tone="soft">
          Experienced workers who know you can vouch for you from your Karma card.{' '}
          {v.vouches.received} of {v.vouches.needed} so far. Vouching is a promise: if you break
          trust, they lose Karma too.
        </Text>
      </Card>

      {v.checks.length ? (
        <>
          <SectionTitle title="My checks" />
          <Card>
            {v.checks.map((c) => (
              <View key={c.id} style={{ paddingVertical: space.xs, gap: 2 }}>
                <Row gap={space.sm}>
                  <Text variant="bodyStrong" style={{ flex: 1 }}>
                    {c.kind === 'selfie'
                      ? 'Selfie'
                      : c.kind === 'police'
                        ? 'Police certificate'
                        : c.kind === 'id_seen'
                          ? 'ID seen in person'
                          : 'Host property'}
                  </Text>
                  <Badge label={STATUS[c.status].label} tone={STATUS[c.status].tone} />
                </Row>
                <Text variant="small" tone="muted">
                  Sent {shortDate(c.submittedAt)}
                  {c.expiresAt ? ` · valid until ${shortDate(c.expiresAt)}` : ''}
                </Text>
                {c.note ? (
                  <Text variant="small" tone="danger">
                    {c.note}
                  </Text>
                ) : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

/** Same live camera, but the back one, to photograph a certificate. */
function SelfieCameraBack({ onPhoto }: { onPhoto: (uri: string) => void }) {
  return <SelfieCamera onPhoto={onPhoto} facing="back" />;
}
