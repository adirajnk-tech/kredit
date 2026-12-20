import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorMessage } from '@/api';
import { Button, Text } from '@/design/components';
import { color, font, radius, space } from '@/design/tokens';
import { relative } from '@/lib/format';
import { useMe } from '@/state/session';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

/** Task chat. Phone numbers are never shared; messages poll every few seconds. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const messages = useAsync(() => api.listMessages(id), [id], { pollMs: 3000 });
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    try {
      await api.sendMessage(id, body);
      messages.reload();
    } catch (e) {
      setText(body);
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: color.paper }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, alignItems: 'center' }}
      >
        <View style={{ width: '100%', maxWidth: 640, gap: space.sm }}>
          <Text variant="small" tone="muted" center>
            Messages are only for this job. Never share OTPs or bank details.
          </Text>
          {(messages.data ?? []).map((m) => {
            const mine = m.senderId === me.user.id || m.senderId === 'me';
            return (
              <View key={m.id} style={{ gap: 4 }}>
                <View
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    backgroundColor: mine ? color.brand : color.card,
                    borderRadius: radius.lg,
                    borderBottomRightRadius: mine ? 4 : radius.lg,
                    borderBottomLeftRadius: mine ? radius.lg : 4,
                    paddingHorizontal: space.md,
                    paddingVertical: space.sm,
                  }}
                >
                  <Text style={{ color: mine ? color.white : color.ink }}>{m.body}</Text>
                  <Text
                    variant="caption"
                    style={{ color: mine ? '#CFE7DD' : color.inkMuted, marginTop: 2 }}
                  >
                    {relative(m.createdAt)}
                  </Text>
                </View>
                {m.warning ? (
                  <View
                    accessibilityRole="alert"
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      maxWidth: '90%',
                      backgroundColor: mine ? color.infoSoft : color.dangerSoft,
                      borderRadius: radius.md,
                      padding: space.sm,
                    }}
                  >
                    <Text variant="small" tone={mine ? 'soft' : 'danger'}>
                      {mine
                        ? 'KREDIT showed the other person a safety tip with this message.'
                        : `⚠️ ${m.warning}`}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          gap: space.sm,
          padding: space.md,
          paddingBottom: space.md + insets.bottom,
          backgroundColor: color.card,
          borderTopWidth: 1,
          borderTopColor: color.line,
          alignItems: 'center',
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a message"
          placeholderTextColor={color.inkMuted}
          onSubmitEditing={send}
          returnKeyType="send"
          maxLength={1000}
          accessibilityLabel="Message"
          style={[
            font.body,
            {
              flex: 1,
              minHeight: 44,
              borderRadius: radius.pill,
              backgroundColor: color.paper,
              paddingHorizontal: space.lg,
              color: color.ink,
            },
          ]}
        />
        <Button title="Send" size="sm" onPress={send} disabled={!text.trim()} />
      </View>
    </KeyboardAvoidingView>
  );
}
