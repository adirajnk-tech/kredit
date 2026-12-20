import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, errorMessage, type ReportReason, type ReportTarget } from '@/api';
import { Button, Chip, ErrorBanner, Field, Row, Text } from '@/design/components';
import { color, radius, space } from '@/design/tokens';

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'unsafe', label: '⚠️ Unsafe' },
  { value: 'scam', label: '💸 Scam or asks for money' },
  { value: 'fake', label: '🎭 Fake' },
  { value: 'offensive', label: '🚫 Rude or offensive' },
  { value: 'wrong_info', label: '❓ Wrong information' },
  { value: 'other', label: 'Something else' },
];

/**
 * A small "Report" link that opens a short form in place. Staff in Goa read every report; nothing
 * is hidden automatically, so one angry person cannot take someone's post down.
 */
export function ReportButton({
  targetType,
  targetId,
  what,
}: {
  targetType: ReportTarget;
  targetId: string;
  /** Shown in the form, for example "this ride". */
  what: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (done) {
    return (
      <Text variant="small" tone="success">
        ✓ {done}
      </Text>
    );
  }

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Report ${what}`}
        hitSlop={8}
        style={{ alignSelf: 'flex-start', paddingVertical: space.xs }}
      >
        <Text variant="small" tone="muted">
          🚩 Report
        </Text>
      </Pressable>
    );
  }

  const send = async () => {
    if (!reason) return;
    setError(null);
    try {
      const r = await api.reportContent({
        targetType,
        targetId,
        reason,
        details: details.trim() || null,
      });
      setDone(r.duplicate ? 'You already reported this. Our team has it.' : r.message);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <View
      style={{
        gap: space.sm,
        padding: space.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.card,
      }}
    >
      <Text variant="bodyStrong">What is wrong with {what}?</Text>
      <Row wrap gap={space.xs}>
        {REASONS.map((r) => (
          <Chip
            key={r.value}
            label={r.label}
            selected={reason === r.value}
            onPress={() => setReason(r.value)}
          />
        ))}
      </Row>
      <Field
        label="Tell us more (optional)"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={500}
        placeholder="What happened?"
      />
      <Text variant="small" tone="muted">
        The person is not told who reported them. In danger? Use SOS or call 112.
      </Text>
      {error ? <ErrorBanner message={error} /> : null}
      <Row gap={space.sm}>
        <Button title="Send report" size="sm" disabled={!reason} onPress={send} />
        <Button title="Cancel" size="sm" variant="ghost" onPress={() => setOpen(false)} />
      </Row>
    </View>
  );
}
