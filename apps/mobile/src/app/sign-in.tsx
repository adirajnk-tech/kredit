import { router } from 'expo-router';
import { useState } from 'react';
import { errorMessage, isDemo } from '@/api';
import { phoneAuth } from '@/auth/provider';
import { Button, Card, Field, Screen, Stack, Text } from '@/design/components';
import { space } from '@/design/tokens';
import { normalizeIndianPhone } from '@/lib/format';
import { useSession } from '@/state/session';

export default function SignIn() {
  const { signInWithPhone } = useSession();
  const [phone, setPhone] = useState(isDemo ? '98765 43210' : '');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const e164 = normalizeIndianPhone(phone);

  const sendCode = async () => {
    setError(null);
    if (!e164) return setError('Enter a 10-digit Indian mobile number');
    try {
      const res = await phoneAuth.sendCode(e164);
      setHint(res.hint);
      setStep('code');
      if (isDemo) setCode('123456');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const verify = async () => {
    setError(null);
    try {
      const { isNewUser } = await signInWithPhone(e164!, code.trim());
      router.replace(isNewUser ? '/onboarding' : '/home');
    } catch (e) {
      setError(e instanceof Error && !('status' in e) ? e.message : errorMessage(e));
    }
  };

  return (
    <Screen>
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
    </Screen>
  );
}
