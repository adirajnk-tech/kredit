import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../client';
import { DemoApi } from './demo-api';

const rule = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof ApiError ? (e.rule ?? e.code) : String(e);
  }
  return 'no error';
};

describe('DemoApi plays the other person and enforces the same rules as the server', () => {
  let api: DemoApi;
  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api = new DemoApi();
    await api.signIn();
  });
  afterEach(() => vi.useRealTimers());
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
  };

  it('runs a customer job from posting to closed', async () => {
    const task = await api.postTask({
      categorySlug: 'plumber',
      title: 'Fix tap',
      location: { lat: 15.4909, lng: 73.8278 },
      budgetPaise: 80_000,
      scheduledFor: new Date().toISOString(),
    });
    const ranked = await api.suggestWorkers(task.id);
    expect(ranked.length).toBeGreaterThan(1);
    expect(ranked[0]!.matchScore).toBeGreaterThanOrEqual(ranked[1]!.matchScore);
    expect(ranked.some((w) => w.workerId === 'w-joseph')).toBe(true);
    expect(await rule(api.sendOffers(task.id, []))).toBe('offer_limit');

    await api.sendOffers(task.id, [ranked[0]!.workerId]);
    await wait(3000);
    expect((await api.getTask(task.id)).task.status).toBe('assigned');
    expect((await api.getCodes(task.id)).startCode).toMatch(/^\d{4}$/);
    await wait(6000);
    expect((await api.getTask(task.id)).task.status).toBe('in_progress');
    await wait(6000);
    expect((await api.getTask(task.id)).task.status).toBe('completed');

    expect(await rule(api.reportPayment(task.id, 80_000, '123'))).toBe('VALIDATION_FAILED');
    await api.reportPayment(task.id, 80_000, '412345678901');
    await wait(3000);
    expect((await api.getTask(task.id)).task.status).toBe('paid');
    await api.rate(task.id, 5, ['on_time']);
    expect(await rule(api.rate(task.id, 5, []))).toBe('CONFLICT');
    await wait(3000);
    expect((await api.getTask(task.id)).task.status).toBe('closed');
  });

  it('runs a worker job and awards Karma with the real formula', async () => {
    const before = (await api.getKarma()).events.length;
    const [offer] = await api.listOffers();
    await api.respondToOffer(offer!.offer.id, true);
    expect(await rule(api.respondToOffer(offer!.offer.id, true))).toBe('offer_closed');
    const id = offer!.task.id;
    expect(await rule(api.startTask(id, '0000'))).toBe('wrong_code');
    await api.startTask(id, api.demoCodeFor(id)!);
    await api.completeTask(id, api.demoCodeFor(id)!);
    await wait(3000);
    const detail = await api.getTask(id);
    expect(detail.payment?.status).toBe('reported');
    await api.confirmPayment(id, true);
    await wait(3000);
    expect((await api.getTask(id)).task.status).toBe('paid');
    await api.rate(id, 5, []);
    const karma = await api.getKarma();
    // On-time bonus plus a 5-star ₹600 job (size weight 1.0) = 5 + 50.
    expect(karma.events.length).toBe(before + 2);
    expect(karma.events[0]).toMatchObject({ source: 'job', points: 50 });
    expect((await api.getTask(id)).task.status).toBe('closed');
  });

  it('enforces event rules: leader cannot join, distance, check-out after check-in', async () => {
    expect(await rule(api.joinEvent('e-river'))).toBe('leader_cannot_join');
    await api.joinEvent('e-beach');
    expect(await rule(api.joinEvent('e-beach'))).toBe('CONFLICT');
    const event = (await api.getEvent('e-beach')).event;
    expect(await rule(api.checkIn('e-beach', 'KARMA1', { lat: 15.6, lng: 73.8 }, 'in'))).toBe(
      'too_far',
    );
    expect(await rule(api.checkIn('e-beach', 'KARMA1', event, 'out'))).toBe('not_checked_in');
    await api.checkIn('e-beach', 'KARMA1', event, 'in');
    await api.checkIn('e-beach', 'KARMA1', event, 'out');
    expect((await api.getEvent('e-beach')).myAttendance?.checkedOutAt).not.toBeNull();
  });

  it('runs the trust and safety flows: 18+, selfie check, SOS and data requests', async () => {
    expect(await rule(api.updateMe({ birthYear: 2015, confirmAdult: true }))).toBe('under_18');
    const me = await api.updateMe({ birthYear: 1990, confirmAdult: true });
    expect(me.adultConfirmed).toBe(true);

    expect((await api.getVerification()).level).toBe(0);
    await api.submitSelfie(await api.uploadPhoto('verification', 'blob:selfie'));
    expect(await rule(api.submitSelfie('blob:again'))).toBe('CONFLICT');
    await wait(6000);
    const verified = await api.getVerification();
    expect(verified.badges).toContain('selfie');
    expect(verified.jobsLeftBeforeCheck).toBeNull();

    expect(await rule(api.setEmergencyContact({ name: 'Aai', phone: '123' }))).toBe(
      'VALIDATION_FAILED',
    );
    await api.setEmergencyContact({ name: 'Aai', phone: '98220 12345' });
    const sos = await api.sos({ lat: 15.49, lng: 73.82 });
    expect(sos.emergencyNumbers[0]!.number).toBe('112');
    expect(sos.emergencyContact?.phone).toBe('+919822012345');
    const tickets = await api.listTickets();
    expect(tickets[0]!.kind).toBe('safety');

    const exported = (await api.exportMyData()) as { format: string };
    expect(exported.format).toBe('kredit-export-v1');
  });

  it('adds a safety tip to scam-like chat messages', async () => {
    const [task] = await api.listTasks('customer');
    const msg = await api.sendMessage(task!.id, 'Send Rs 500 advance first');
    expect(msg.warning).toMatch(/never asks you to pay/i);
    const ok = await api.sendMessage(task!.id, 'See you at 10');
    expect(ok.warning).toBeNull();
  });
});
