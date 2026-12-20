import { useState } from 'react';
import { Platform, View } from 'react-native';
import { errorMessage, isDemo } from '@/api';
import { Button, Card, Field, Stack, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { normalizeIndianPhone } from '@/lib/format';
import { googleIdToken, RECAPTCHA_ELEMENT_ID } from './firebase';
import { phoneAuth } from './provider';

/**
 * Phone number and SMS code, plus Google on the web when Firebase is configured. Used by the
 * sign-in screen and by the website page the Android app opens. `onToken` gets the ID token.
 */
export function SignInForm({ onToken }: { onToken: (idToken: string) => Promise<unknown> }) {
  const [phone, setPhone] = useState(isDemo ? '98765 43210' : '');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const e164 = normalizeIndianPhone(phone);
  const withGoogle = phoneAuth.name === 'firebase' && Platform.OS === 'web';

  const fail = (e: unknown) =>
    setError(e instanceof Error && !('status' in e) ? e.message : errorMessage(e));

  const sendCode = async () => {
    setError(null);
    if (!e164) return setError('Enter a 10-digit Indian mobile number');
    try {
      const res = await phoneAuth.sendCode(e164);
      setHint(res.hint);
      setStep('code');
      if (isDemo) setCode('123456');
    } catch (e) {
      fail(e);
    }
  };

  const verify = async () => {
    setError(null);
    try {
      await onToken(await phoneAuth.verify(e164!, code.trim()));
    } catch (e) {
      fail(e);
    }
  };

  const google = async () => {
    setError(null);
    try {
      await onToken(await googleIdToken());
    } catch (e) {
      fail(e);
    }
  };

  return (
    <>
      {step === 'phone' ? (
        <Stack gap={space.lg}>
          <Text variant="title">Your mobile number</Text>
          <Text tone="soft">
            We send a one-time code to check it is you. Your number is never shown to others.
          </Text>
          <Field
            label="Mobile number"
            prefix="+91"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={14}
            error={error}
            placeholder="98765 43210"
            onSubmitEditing={sendCode}
          />
          <Button title="Send code" onPress={sendCode} disabled={!phone.trim()} />
          {withGoogle ? (
            <>
              <Text variant="small" tone="muted" center>
                or, if you are hiring
              </Text>
              <Button title="Continue with Google" variant="secondary" onPress={google} />
            </>
          ) : null}
          <Text variant="small" tone="muted">
            By continuing you agree to the Terms and Privacy Policy. You must be 18 or older.
          </Text>
        </Stack>
      ) : (
        <Stack gap={space.lg}>
          <Text variant="title">Enter the code</Text>
          <Text tone="soft">Sent to {e164}.</Text>
          {hint ? (
            <Card tone="marigold">
              <Text>{hint}</Text>
            </Card>
          ) : null}
          <Field
            label="6-digit code"
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={6}
            error={error}
            onSubmitEditing={verify}
          />
          <Button title="Verify and continue" onPress={verify} disabled={code.length !== 6} />
          <Button title="Change number" variant="ghost" onPress={() => setStep('phone')} />
        </Stack>
      )}
      {/* Invisible reCAPTCHA for Firebase phone sign-in attaches here (web only). */}
      <View nativeID={RECAPTCHA_ELEMENT_ID} />
    </>
  );
}
