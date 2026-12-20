import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { api, errorMessage, type SosResult } from '@/api';
import { Button, Card, Row, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { currentLocation, PANAJI } from '@/lib/location';

const open = (url: string) => Linking.openURL(url).catch(() => undefined);

/**
 * The SOS button. One tap asks to confirm (so a pocket press does nothing), a second tap alerts
 * the KREDIT safety team with the location and shows emergency numbers and a ready message for
 * the person's emergency contact. Calling 112 never waits for our server.
 */
export function SosButton({ taskId, compact }: { taskId?: string; compact?: boolean }) {
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<SosResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setError(null);
    const location = (await currentLocation()) ?? { ...PANAJI, accuracyM: 5000 };
    try {
      setResult(await api.sos(location, taskId));
    } catch (e) {
      setError(`${errorMessage(e)}. Call 112 directly.`);
    } finally {
      setArmed(false);
    }
  };

  if (result) {
    const contact = result.emergencyContact;
    const text = encodeURIComponent(result.shareMessage);
    const digits = contact?.phone?.replace('+', '') ?? '';
    return (
      <Card tone="danger">
        <Text variant="heading">Help is on the way</Text>
        <Text variant="small" tone="soft">
          Our Goa safety team has your location (request {result.reference}). If you are in danger,
          call 112 now.
        </Text>
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {result.emergencyNumbers.map((n) => (
            <Button
              key={n.number}
              title={`Call ${n.number} · ${n.label}`}
              variant={n.number === '112' ? 'danger' : 'secondary'}
              onPress={() => open(`tel:${n.number}`)}
            />
          ))}
          {contact?.phone ? (
            <>
              <Button
                title={`WhatsApp ${contact.name ?? 'my emergency contact'}`}
                variant="secondary"
                onPress={() => open(`https://wa.me/${digits}?text=${text}`)}
              />
              <Button
                title={`SMS ${contact.name ?? 'my emergency contact'}`}
                variant="secondary"
                onPress={() =>
                  open(`sms:${contact.phone}${Platform.OS === 'ios' ? '&' : '?'}body=${text}`)
                }
              />
            </>
          ) : (
            <Text variant="small" tone="soft">
              Tip: add an emergency contact in Me → Privacy and data, so you can alert them in one
              tap.
            </Text>
          )}
        </View>
      </Card>
    );
  }

  return (
    <View style={{ gap: space.sm }}>
      {armed ? (
        <Card tone="danger">
          <Text variant="bodyStrong">Send an SOS?</Text>
          <Text variant="small" tone="soft">
            We share your location with the KREDIT safety team and show you emergency numbers.
          </Text>
          <Row style={{ marginTop: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="secondary" onPress={() => setArmed(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Send SOS" variant="danger" onPress={send} />
            </View>
          </Row>
        </Card>
      ) : (
        <Button
          title={compact ? 'SOS' : 'SOS · I feel unsafe'}
          icon="🆘"
          variant="danger"
          size={compact ? 'sm' : 'lg'}
          onPress={() => setArmed(true)}
          accessibilityHint="Asks you to confirm, then alerts the KREDIT safety team"
        />
      )}
      {error ? <Text tone="danger">{error}</Text> : null}
    </View>
  );
}
