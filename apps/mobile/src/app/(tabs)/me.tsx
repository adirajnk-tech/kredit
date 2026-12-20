import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api, errorMessage, isDemo } from '@/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  KeyValue,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/design/components';
import { space } from '@/design/tokens';
import { categoryName, useCategories } from '@/lib/categories';
import { shortDate } from '@/lib/format';
import { useMe, useSession } from '@/state/session';
import { useToast } from '@/state/toast';

const LANG = { en: 'English', hi: 'हिन्दी', kok: 'कोंकणी', mr: 'मराठी' } as const;

export default function MeScreen() {
  const me = useMe();
  const { signOut } = useSession();
  const toast = useToast();
  const categories = useCategories();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const u = me.user;
  const w = me.worker;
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
        <Row gap={space.md}>
          <Avatar name={u.displayName} size={60} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{u.displayName}</Text>
            <Text tone="soft">{u.phone ?? u.email}</Text>
            <Row wrap gap={space.xs} style={{ marginTop: space.xs }}>
              {u.roles.map((r) => (
                <Badge
                  key={r}
                  label={r}
                  tone={r === 'admin' ? 'danger' : r === 'leader' ? 'marigold' : 'brand'}
                />
              ))}
            </Row>
          </View>
        </Row>
        <Divider />
        <KeyValue label="Area" value={u.area ?? '–'} />
        <KeyValue label="Language" value={LANG[u.language]} />
        <KeyValue label="Member since" value={shortDate(u.createdAt)} />
      </Card>

      <SectionTitle
        title="Work profile"
        action={
          <Button
            title={w ? 'Edit' : 'Set up'}
            size="sm"
            variant="ghost"
            onPress={() => router.push(w ? '/worker-setup' : '/worker-setup?first=1')}
          />
        }
      />
      {w ? (
        <Card>
          {w.headline ? <Text variant="bodyStrong">{w.headline}</Text> : null}
          <Text tone="soft" variant="small" style={{ marginTop: space.xs }}>
            {w.skills.map((s) => categoryName(categories, s)).join(' · ')}
          </Text>
          <Divider />
          <KeyValue label="UPI ID" value={w.upiVpa ?? 'Not set'} />
          <KeyValue label="Travel up to" value={`${w.radiusKm} km`} />
          <KeyValue label="Status" value={w.isAvailable ? 'Available' : 'Offline'} />
          <View style={{ marginTop: space.sm }}>
            <Button
              title="View my public Karma card"
              variant="secondary"
              onPress={() => router.push(`/worker/${u.id}`)}
            />
          </View>
        </Card>
      ) : (
        <Card tone="marigold">
          <Text>Want work? Add your skills and UPI ID to start getting offers.</Text>
        </Card>
      )}

      {u.roles.includes('admin') ? (
        <>
          <SectionTitle title="Admin" />
          <Card onPress={() => router.push('/admin')} accessibilityLabel="Open trust and safety">
            <Text variant="heading">🛡️ Trust and safety</Text>
            <Text tone="soft" variant="small">
              Fraud flags, risk tiers, disputes and Karma freezes.
            </Text>
          </Card>
        </>
      ) : null}

      <SectionTitle title="Privacy" />
      <Card>
        <Text variant="small" tone="soft">
          KREDIT never asks for Aadhaar. Contacts are stored only as one-way codes. Your location is
          used for matching and fraud checks and is deleted with your account. Karma is a reputation
          score, not a credit score, and is never shared with lenders without your consent.
        </Text>
        <View style={{ marginTop: space.md, gap: space.sm }}>
          {confirmDelete ? (
            <Card tone="danger">
              <Text variant="bodyStrong">Delete your account?</Text>
              <Text variant="small" tone="soft">
                Your name, number, profile and location history are erased. Past jobs stay for the
                other person, without your name.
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

      <Button
        title="Help on WhatsApp"
        variant="ghost"
        onPress={() => Linking.openURL('https://wa.me/?text=KREDIT%20help').catch(() => undefined)}
      />
      <Button
        title="Sign out"
        variant="secondary"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
      <Text variant="small" tone="muted" center>
        KREDIT pilot {isDemo ? '· demo mode' : ''} · v0.1
      </Text>
    </Screen>
  );
}
