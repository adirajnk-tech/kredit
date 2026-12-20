import { Stack as RouterStack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { api, errorMessage, isDemo, type TaskDetail } from '@/api';
import { DemoApi } from '@/api/demo/demo-api';
import { SosButton } from '@/components/SosButton';
import { Stepper } from '@/components/Stepper';
import { STATUS_LABEL } from '@/components/TaskCard';
import { WorkerSuggestion, workerNames } from '@/components/WorkerSuggestion';
import {
  Badge,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ErrorBanner,
  Field,
  KeyValue,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Stack,
  Text,
} from '@/design/components';
import { color, radius, space } from '@/design/tokens';
import { categoryIcon, categoryName, useCategories } from '@/lib/categories';
import { dateTime, relative, rupees } from '@/lib/format';
import { currentLocation } from '@/lib/location';
import { useToast } from '@/state/toast';
import { useAsync } from '@/state/use-async';

type Reload = () => void;

function BigCode({ label, code, note }: { label: string; code: string; note: string }) {
  return (
    <Card tone="marigold" style={{ alignItems: 'center' }}>
      <Text variant="caption" tone="marigold">
        {label}
      </Text>
      <Text
        accessibilityLabel={`${label}: ${code.split('').join(' ')}`}
        style={{
          fontSize: 48,
          lineHeight: 56,
          fontWeight: '900',
          letterSpacing: 12,
          color: color.ink,
          marginVertical: space.sm,
        }}
      >
        {code}
      </Text>
      <Text tone="soft" center variant="small">
        {note}
      </Text>
    </Card>
  );
}

/* ---------------- Customer side ---------------- */

function ChooseWorkers({ taskId, reload }: { taskId: string; reload: Reload }) {
  const suggestions = useAsync(() => api.suggestWorkers(taskId), [taskId]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));
  const send = async () => {
    setError(null);
    try {
      await api.sendOffers(taskId, picked);
      toast(
        `Offer sent to ${picked.length} worker${picked.length > 1 ? 's' : ''}. First to accept gets the job.`,
      );
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  if (suggestions.loading) return <Loading label="Finding the best workers nearby" />;
  if (suggestions.error)
    return <ErrorBanner message={suggestions.error} onRetry={suggestions.reload} />;
  const list = suggestions.data ?? [];
  if (list.length === 0) {
    return (
      <EmptyState
        icon="🔎"
        title="No workers available nearby yet"
        body="We will keep looking. Invite a worker you trust to join KREDIT so they can take this job."
      />
    );
  }
  return (
    <Stack>
      <SectionTitle title="Best workers for this job" />
      <Text tone="soft" variant="small">
        Pick up to 3. They get 15 minutes to accept; the first one gets the job.
      </Text>
      {list.map((w, i) => (
        <WorkerSuggestion
          key={w.workerId}
          worker={w}
          rank={i + 1}
          selected={picked.includes(w.workerId)}
          onToggle={() => toggle(w.workerId)}
        />
      ))}
      {error ? <Text tone="danger">{error}</Text> : null}
      <Button
        title={picked.length ? `Send offer to ${picked.length}` : 'Select workers to send an offer'}
        disabled={picked.length === 0}
        onPress={send}
      />
    </Stack>
  );
}

function PayWorker({ detail, reload }: { detail: TaskDetail; reload: Reload }) {
  const toast = useToast();
  const instructions = useAsync(() => api.getPaymentInstructions(detail.task.id), [detail.task.id]);
  const [utr, setUtr] = useState('');
  const [amount, setAmount] = useState(String(detail.task.budgetPaise / 100));
  const [error, setError] = useState<string | null>(null);
  const [openedUpi, setOpenedUpi] = useState(false);
  const i = instructions.data;
  const openUpi = async () => {
    if (!i) return;
    setOpenedUpi(true);
    if (Platform.OS === 'web') {
      toast('On a phone this opens your UPI app (GPay, PhonePe, Paytm…).', 'info');
      return;
    }
    const ok = await Linking.canOpenURL(i.upiLink).catch(() => false);
    if (ok) await Linking.openURL(i.upiLink);
    else toast('No UPI app found. Pay to the UPI ID shown.', 'info');
  };
  const submit = async () => {
    setError(null);
    if (!/^\d{12}$/.test(utr))
      return setError('The UPI reference (UTR) is the 12-digit number on your payment receipt');
    try {
      await api.reportPayment(detail.task.id, Math.round(Number(amount) * 100), utr);
      toast('Payment recorded. The worker will confirm it.');
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  if (detail.payment) {
    return (
      <Card tone="info">
        <Text variant="heading">Waiting for the worker to confirm</Text>
        <Text tone="soft">
          You recorded {rupees(detail.payment.amountPaise)} with UTR {detail.payment.upiReference}.
          Karma is awarded once they confirm.
        </Text>
      </Card>
    );
  }
  return (
    <Card>
      <Text variant="heading">Pay the worker directly</Text>
      <Text tone="soft" variant="small">
        KREDIT never holds your money. Pay on UPI, then enter the reference number so the job
        counts.
      </Text>
      {i ? (
        <View style={{ marginVertical: space.md, gap: space.xs }}>
          <KeyValue label="Pay to" value={i.payeeName ?? 'Worker'} />
          <KeyValue label="UPI ID" value={i.payeeVpa} />
          <KeyValue label="Amount" value={rupees(i.suggestedAmountPaise)} />
        </View>
      ) : (
        <Loading />
      )}
      <Stack>
        <Button
          title={`Pay ${rupees(detail.task.budgetPaise)} with UPI`}
          variant="marigold"
          onPress={openUpi}
        />
        {openedUpi || isDemo ? (
          <>
            <Field
              label="Amount paid"
              prefix="₹"
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^\d]/g, ''))}
              keyboardType="number-pad"
            />
            <Field
              label="UPI reference (UTR)"
              value={utr}
              onChangeText={(t) => setUtr(t.replace(/\D/g, '').slice(0, 12))}
              keyboardType="number-pad"
              placeholder="12 digits from your UPI app"
              error={error}
              hint={
                isDemo
                  ? 'Demo: type any 12 digits, e.g. 412345678901'
                  : 'Find it under transaction details in your UPI app.'
              }
            />
            <Button title="I have paid" onPress={submit} disabled={utr.length !== 12} />
          </>
        ) : null}
      </Stack>
    </Card>
  );
}

/* ---------------- Worker side ---------------- */

function EnterCode({
  detail,
  phase,
  reload,
}: {
  detail: TaskDetail;
  phase: 'start' | 'finish';
  reload: Reload;
}) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const demoCode = api instanceof DemoApi ? api.demoCodeFor(detail.task.id) : null;
  const submit = async () => {
    setError(null);
    try {
      const location = (await currentLocation()) ?? undefined;
      if (phase === 'start') await api.startTask(detail.task.id, code, location);
      else await api.completeTask(detail.task.id, code, location);
      toast(phase === 'start' ? 'Job started. Good luck!' : 'Job finished. Waiting for payment.');
      setCode('');
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Card>
      <Text variant="heading">
        {phase === 'start' ? 'Arrived? Start the job' : 'Done? Finish the job'}
      </Text>
      <Text tone="soft" variant="small">
        Ask the customer for the 4-digit {phase} code. It proves you were there, which earns you
        Karma.
      </Text>
      {demoCode ? (
        <Card tone="marigold" style={{ marginTop: space.sm, padding: space.md }}>
          <Text variant="small">Demo: the customer reads out {demoCode}</Text>
        </Card>
      ) : null}
      <View style={{ marginTop: space.md, gap: space.md }}>
        <Field
          label={`${phase} code`}
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          error={error}
          style={{ fontSize: 28, letterSpacing: 10, textAlign: 'center' }}
        />
        <Button
          title={phase === 'start' ? 'Start job' : 'Finish job'}
          onPress={submit}
          disabled={code.length !== 4}
        />
      </View>
    </Card>
  );
}

function ConfirmPayment({ detail, reload }: { detail: TaskDetail; reload: Reload }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const p = detail.payment;
  if (!p) {
    return (
      <Card tone="info">
        <Text variant="heading">Waiting for the customer to pay</Text>
        <Text tone="soft">
          They pay {rupees(detail.task.budgetPaise)} straight to your UPI ID. You will be asked to
          confirm.
        </Text>
      </Card>
    );
  }
  const answer = async (received: boolean) => {
    setError(null);
    try {
      await api.confirmPayment(detail.task.id, received);
      toast(
        received
          ? 'Payment confirmed. Karma is on its way!'
          : 'We opened a review. An admin will check.',
        received ? 'success' : 'info',
      );
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Card tone="marigold">
      <Text variant="heading">Did you receive {rupees(p.amountPaise)}?</Text>
      <Text tone="soft">Check your UPI app for reference {p.upiReference}.</Text>
      {error ? <Text tone="danger">{error}</Text> : null}
      <Row style={{ marginTop: space.md }}>
        <View style={{ flex: 1 }}>
          <Button title="Not received" variant="danger" onPress={() => answer(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Yes, received" onPress={() => answer(true)} />
        </View>
      </Row>
    </Card>
  );
}

/* ---------------- Both sides ---------------- */

const TAGS = {
  customer: [
    ['on_time', 'On time'],
    ['clean_work', 'Clean work'],
    ['polite', 'Polite'],
    ['good_value', 'Good value'],
    ['expert', 'Expert'],
  ],
  worker: [
    ['paid_on_time', 'Paid on time'],
    ['clear_instructions', 'Clear instructions'],
    ['respectful', 'Respectful'],
    ['safe_place', 'Safe place'],
  ],
} as const;

function RateOther({ detail, reload }: { detail: TaskDetail; reload: Reload }) {
  const toast = useToast();
  const ratings = useAsync(() => api.listRatings(detail.task.id), [detail.task.id], {
    pollMs: 3000,
  });
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mine = (ratings.data ?? []).find((r) =>
    detail.viewerRole === 'customer'
      ? r.direction === 'customer_to_worker'
      : r.direction === 'worker_to_customer',
  );
  if (mine) {
    return (
      <Card tone="brand">
        <Text variant="heading">Thanks for rating {'★'.repeat(mine.stars)}</Text>
        <Text tone="soft">
          Ratings stay hidden until both sides rate, so nobody rates in revenge.
        </Text>
      </Card>
    );
  }
  const submit = async () => {
    setError(null);
    try {
      await api.rate(detail.task.id, stars, tags, comment.trim() || undefined);
      toast('Rating saved');
      ratings.reload();
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const tagList = TAGS[detail.viewerRole];
  return (
    <Card>
      <Text variant="heading">
        Rate the {detail.viewerRole === 'customer' ? 'worker' : 'customer'}
      </Text>
      <Row style={{ marginVertical: space.md, justifyContent: 'center' }} gap={space.xs}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Text
            key={n}
            onPress={() => setStars(n)}
            accessibilityRole="button"
            accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
            style={{
              fontSize: 40,
              lineHeight: 48,
              color: n <= stars ? color.marigold : color.line,
              paddingHorizontal: 2,
            }}
          >
            ★
          </Text>
        ))}
      </Row>
      <Row wrap>
        {tagList.map(([key, label]) => (
          <Chip
            key={key}
            label={label}
            selected={tags.includes(key)}
            onPress={() =>
              setTags((t) => (t.includes(key) ? t.filter((x) => x !== key) : [...t, key]))
            }
          />
        ))}
      </Row>
      <View style={{ marginTop: space.md, gap: space.md }}>
        <Field
          label="Comment (optional)"
          value={comment}
          onChangeText={setComment}
          maxLength={500}
        />
        {error ? <Text tone="danger">{error}</Text> : null}
        <Button title="Submit rating" onPress={submit} />
      </View>
    </Card>
  );
}

function Dispute({ detail, reload }: { detail: TaskDetail; reload: Reload }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  if (!['completed', 'paid'].includes(detail.task.status)) return null;
  if (!open)
    return <Button title="Report a problem" variant="ghost" onPress={() => setOpen(true)} />;
  const submit = async () => {
    setError(null);
    if (text.trim().length < 10) return setError('Tell us a little more (at least 10 characters)');
    try {
      await api.raiseDispute(detail.task.id, 'quality', text.trim());
      toast('Thanks. A KREDIT admin will review within 24 hours.', 'info');
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Card tone="danger">
      <Text variant="heading">What went wrong?</Text>
      <View style={{ marginTop: space.sm, gap: space.md }}>
        <Field
          label="Describe the problem"
          value={text}
          onChangeText={setText}
          multiline
          error={error}
        />
        <Button title="Send to KREDIT review" variant="danger" onPress={submit} />
      </View>
    </Card>
  );
}

function Actions({ detail, reload }: { detail: TaskDetail; reload: Reload }) {
  const toast = useToast();
  const { task, viewerRole } = detail;
  const codes = useAsync(
    () =>
      viewerRole === 'customer' && ['assigned', 'in_progress'].includes(task.status)
        ? api.getCodes(task.id)
        : Promise.resolve(null),
    [task.id, task.status, viewerRole],
  );
  const cancel = async () => {
    try {
      await api.cancelTask(task.id, 'Cancelled by customer');
      toast('Job cancelled', 'info');
      reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  const noShow = async () => {
    try {
      await api.reportNoShow(task.id);
      toast('Reported. You can offer the job to someone else now.', 'info');
      reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  if (viewerRole === 'customer') {
    switch (task.status) {
      case 'open':
        return (
          <>
            <ChooseWorkers taskId={task.id} reload={reload} />
            <Button title="Cancel job" variant="ghost" onPress={cancel} />
          </>
        );
      case 'offered':
        return (
          <>
            <Card tone="info">
              <Text variant="heading">⏳ Waiting for a worker to accept</Text>
              <Text tone="soft">
                Offers expire in 15 minutes. You will see the worker here as soon as one accepts.
              </Text>
              <View style={{ marginTop: space.sm, gap: space.xs }}>
                {detail.offers.map((o) => (
                  <Row key={o.id} style={{ justifyContent: 'space-between' }}>
                    <Text variant="small">{workerNames.get(o.workerId) ?? 'Worker'}</Text>
                    <Badge
                      label={o.status === 'pending' ? 'waiting' : o.status}
                      tone={o.status === 'pending' ? 'warning' : 'neutral'}
                    />
                  </Row>
                ))}
              </View>
            </Card>
            <Button title="Cancel job" variant="ghost" onPress={cancel} />
          </>
        );
      case 'assigned':
        return (
          <>
            {codes.data?.startCode ? (
              <BigCode
                label="START CODE"
                code={codes.data.startCode}
                note={
                  isDemo
                    ? 'Demo: the worker enters this code in a few seconds.'
                    : 'Give this code to the worker only when they arrive.'
                }
              />
            ) : (
              <Loading />
            )}
            <Button
              title="💬 Chat with worker"
              variant="secondary"
              onPress={() => router.push(`/task/chat?id=${task.id}`)}
            />
            {Date.now() - new Date(task.scheduledFor).getTime() > 30 * 60_000 ? (
              <Button title="Worker did not come" variant="danger" onPress={noShow} />
            ) : null}
            <Button title="Cancel job" variant="ghost" onPress={cancel} />
          </>
        );
      case 'in_progress':
        return (
          <>
            {codes.data?.finishCode ? (
              <BigCode
                label="FINISH CODE"
                code={codes.data.finishCode}
                note="Give this code when you are happy the work is done."
              />
            ) : (
              <Loading />
            )}
            <Button
              title="💬 Chat with worker"
              variant="secondary"
              onPress={() => router.push(`/task/chat?id=${task.id}`)}
            />
          </>
        );
      case 'completed':
        return (
          <>
            <PayWorker detail={detail} reload={reload} />
            <Dispute detail={detail} reload={reload} />
          </>
        );
      case 'paid':
        return (
          <>
            <RateOther detail={detail} reload={reload} />
            <Dispute detail={detail} reload={reload} />
          </>
        );
      default:
        return null;
    }
  }

  switch (task.status) {
    case 'assigned':
      return (
        <>
          <EnterCode detail={detail} phase="start" reload={reload} />
          <Button
            title="💬 Chat with customer"
            variant="secondary"
            onPress={() => router.push(`/task/chat?id=${task.id}`)}
          />
        </>
      );
    case 'in_progress':
      return (
        <>
          <EnterCode detail={detail} phase="finish" reload={reload} />
          <Button
            title="💬 Chat with customer"
            variant="secondary"
            onPress={() => router.push(`/task/chat?id=${task.id}`)}
          />
        </>
      );
    case 'completed':
      return (
        <>
          <ConfirmPayment detail={detail} reload={reload} />
          <Dispute detail={detail} reload={reload} />
        </>
      );
    case 'paid':
      return <RateOther detail={detail} reload={reload} />;
    case 'closed':
      return (
        <Card tone="marigold" onPress={() => router.push('/karma')}>
          <Text variant="heading">✨ Karma earned</Text>
          <Text tone="soft">
            This paid, rated job is now part of your Karma and Work Passport. Tap to see your score.
          </Text>
        </Card>
      );
    default:
      return null;
  }
}

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const categories = useCategories();
  const detail = useAsync(() => api.getTask(id), [id], { pollMs: 2500 });
  if (detail.loading && !detail.data) return <Loading label="Loading job" />;
  if (detail.error && !detail.data) {
    return (
      <Screen>
        <ErrorBanner message={detail.error} onRetry={detail.reload} />
      </Screen>
    );
  }
  const d = detail.data!;
  const t = d.task;
  const category = categories.find((c) => c.slug === t.categorySlug);
  const s = STATUS_LABEL[t.status];
  return (
    <Screen refreshing={detail.refreshing} onRefresh={detail.refresh}>
      <RouterStack.Screen options={{ title: categoryName(categories, t.categorySlug) }} />
      <Card>
        <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: radius.md,
              backgroundColor: color.brandSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 28, lineHeight: 34 }}>{categoryIcon(category)}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title">{t.title}</Text>
            <Badge label={s.label} tone={s.tone} />
          </View>
        </Row>
        {t.description ? (
          <Text tone="soft" style={{ marginTop: space.md }}>
            {t.description}
          </Text>
        ) : null}
        <Divider />
        <KeyValue label="Budget" value={rupees(t.budgetPaise)} />
        <KeyValue
          label="When"
          value={`${dateTime(t.scheduledFor)} (${relative(t.scheduledFor)})`}
        />
        {t.addressText ? <KeyValue label="Where" value={t.addressText} /> : null}
        <KeyValue label="You are the" value={d.viewerRole} />
        <View style={{ marginTop: space.md }}>
          <Stepper status={t.status} />
        </View>
      </Card>
      {t.status === 'cancelled' ? (
        <EmptyState icon="🚫" title="This job was cancelled" body="Post a new job any time." />
      ) : null}
      {t.status === 'disputed' ? (
        <Card tone="danger">
          <Text variant="heading">Under review</Text>
          <Text tone="soft">
            A KREDIT admin is looking into this job. Karma for it is on hold until then.
          </Text>
        </Card>
      ) : null}
      {t.status === 'closed' && d.viewerRole === 'customer' ? (
        <Card tone="brand">
          <Text variant="heading">✅ All done</Text>
          <Text tone="soft">Paid and rated. Thank you for helping a worker build their Karma.</Text>
          {t.assignedWorkerId ? (
            <View style={{ marginTop: space.md }}>
              <Button
                title="Hire again"
                variant="secondary"
                onPress={() => router.push(`/task/new?category=${t.categorySlug}`)}
              />
            </View>
          ) : null}
        </Card>
      ) : null}
      <Actions detail={d} reload={detail.reload} />
      {t.status === 'assigned' || t.status === 'in_progress' ? (
        <View style={{ marginTop: space.md }}>
          <SosButton taskId={t.id} />
        </View>
      ) : null}
    </Screen>
  );
}
