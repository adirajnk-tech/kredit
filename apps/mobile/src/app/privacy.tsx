import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { api, type Consent, errorMessage } from '@/api';
import { Button, Card, Divider, Field, Row, Screen, SectionTitle, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { NOTICE_VERSION, PRIVACY_NOTICE } from '@/lib/privacy-notice';
import { useMe, useSession } from '@/state/session';
import { useToast } from '@/state/toast';

const OPTIONAL: { purpose: Consent['purpose']; title: string; body: string }[] = [
  {
    purpose: 'location',
    title: 'Location while using the app',
    body: 'Find work nearby and confirm jobs at the right place.',
  },
  {
    purpose: 'contacts',
    title: 'Contact matching',
    body: 'Shows "hired by someone you know". Numbers become one-way codes. Turning this off deletes them.',
  },
  {
    purpose: 'whatsapp',
    title: 'Job alerts on WhatsApp',
    body: 'Offers and payment reminders on WhatsApp. Turn off any time.',
  },
];

/** Privacy and data: consents, emergency contact, download, delete (DPDP rights in one place). */
export default function PrivacyScreen() {
  const me = useMe();
  const { refreshMe, signOut } = useSession();
  const toast = useToast();
  const notice = PRIVACY_NOTICE[me.user.language] ?? PRIVACY_NOTICE.en;
  const [name, setName] = useState(me.user.emergencyContactName ?? '');
  const [phone, setPhone] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const granted = (p: Consent['purpose']) => me.consents.some((c) => c.purpose === p && c.granted);

  const toggle = async (purpose: Consent['purpose']) => {
    try {
      await api.recordConsent(purpose, !granted(purpose), NOTICE_VERSION);
      await refreshMe();
      toast(granted(purpose) ? 'Turned off' : 'Turned on', 'info');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const saveContact = async () => {
    try {
      await api.setEmergencyContact({ name, phone });
      await refreshMe();
      setPhone('');
      toast('Emergency contact saved', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const download = async () => {
    try {
      const data = JSON.stringify(await api.exportMyData(), null, 2);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'kredit-my-data.json';
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ title: 'My KREDIT data', message: data });
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const deleteAccount = async () => {
    try {
      await api.deleteAccount();
      await signOut();
      toast('Your account and personal data were deleted', 'info');
      router.replace('/welcome');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <Screen>
      <Card>
        <Text variant="heading">{notice.title}</Text>
        <View style={{ gap: space.xs, marginTop: space.sm }}>
          {notice.points.map((p) => (
            <Text key={p} variant="small" tone="soft">
              • {p}
            </Text>
          ))}
        </View>
        <Divider />
        <Text variant="small" tone="soft">
          {notice.rights}
        </Text>
      </Card>

      <SectionTitle title="Your choices" />
      {OPTIONAL.map((o) => {
        const on = granted(o.purpose);
        return (
          <Card
            key={o.purpose}
            onPress={() => toggle(o.purpose)}
            accessibilityLabel={`${o.title}: ${on ? 'on' : 'off'}`}
          >
            <Row gap={space.md}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{o.title}</Text>
                <Text variant="small" tone="soft">
                  {o.body}
                </Text>
              </View>
              <Text variant="heading" tone={on ? 'success' : 'muted'}>
                {on ? 'ON' : 'OFF'}
              </Text>
            </Row>
          </Card>
        );
      })}

      <SectionTitle title="Emergency contact" />
      <Card>
        <Text variant="small" tone="soft">
          Someone we help you alert when you press SOS. Their number is stored encrypted and only
          shown to you.
        </Text>
        {me.user.hasEmergencyContact ? (
          <Text variant="bodyStrong" style={{ marginTop: space.sm }}>
            Saved: {me.user.emergencyContactName}
          </Text>
        ) : null}
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Aai, Rahul" />
        <Field
          label={me.user.hasEmergencyContact ? 'New mobile number' : 'Mobile number'}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="98xxxxxxxx"
        />
        <Button
          title="Save contact"
          variant="secondary"
          onPress={saveContact}
          disabled={name.trim().length < 2 || phone.trim().length < 10}
        />
      </Card>

      <SectionTitle title="Your data" />
      <Card>
        <View style={{ gap: space.sm }}>
          <Button title="Download my data" icon="⬇️" variant="secondary" onPress={download} />
          <Button
            title="Ask to correct something"
            variant="ghost"
            onPress={() => router.push('/support?kind=data_correction')}
          />
          {confirmDelete ? (
            <Card tone="danger">
              <Text variant="bodyStrong">Delete your account?</Text>
              <Text variant="small" tone="soft">
                Your name, number, profile, contacts and location history are erased. Past jobs stay
                for the other person, without your name. This cannot be undone.
              </Text>
              <Row style={{ marginTop: space.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Keep account"
                    variant="secondary"
                    onPress={() => setConfirmDelete(false)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Delete" variant="danger" onPress={deleteAccount} />
                </View>
              </Row>
            </Card>
          ) : (
            <Button
              title="Delete my account"
              variant="danger"
              onPress={() => setConfirmDelete(true)}
            />
          )}
        </View>
      </Card>
      <Text variant="small" tone="muted" center>
        Karma is a reputation score, not a credit score. We never share it with lenders without
        asking you first. Unused accounts are deleted after 3 years, with a reminder first.
      </Text>
    </Screen>
  );
}
