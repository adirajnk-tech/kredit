import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveJobCode } from '../../src/modules/jobs/domain/job-codes.js';
import { DAY_MS, HOUR_MS } from '../../src/shared/domain/clock.js';
import { createTestApp, signInAs, TEST_CONFIG, type TestApp } from '../support/test-app.js';

// Panaji, Goa
const TASK_PIN = { lat: 15.4909, lng: 73.8278 };
const NEARBY = { lat: 15.4989, lng: 73.8278 }; // about 900 m north

describe('full job lifecycle: post, match, work, pay, rate, Karma', () => {
  let t: TestApp;
  let customer: Awaited<ReturnType<typeof signInAs>>;
  let worker: Awaited<ReturnType<typeof signInAs>>;
  let taskId: string;

  beforeAll(async () => {
    // Customer joined weeks ago, so their rating carries normal weight once they have paid history.
    t = await createTestApp(new Date('2026-11-01T04:30:00Z'));
    customer = await signInAs(t, '+919800000001');
    worker = await signInAs(t, '+919800000002');
    t.clock.set(new Date('2026-12-21T04:30:00Z'));
  });

  afterAll(() => t.close());

  it('sets up the worker profile and availability', async () => {
    await worker.http.patch('/v1/me', { displayName: 'Ravi Naik', area: 'Panaji' });
    const notReady = await worker.http.put('/v1/me/availability', { isAvailable: true });
    expect(notReady.status).toBe(422);

    const profile = await worker.http.put('/v1/me/worker-profile', {
      headline: 'Plumber, 8 years',
      skills: ['plumber'],
      radiusKm: 5,
      location: NEARBY,
      upiVpa: 'Ravi.Naik@okaxis',
    });
    expect(profile.status).toBe(200);
    expect(profile.body.upiVpa).toBe('ravi.naik@okaxis');

    const available = await worker.http.put('/v1/me/availability', { isAvailable: true });
    expect(available.body.isAvailable).toBe(true);
  });

  it('refuses a UPI ID that another worker already uses', async () => {
    const other = await signInAs(t, '+919800000009');
    await other.http.patch('/v1/me', { displayName: 'Copycat' });
    const res = await other.http.put('/v1/me/worker-profile', { upiVpa: 'ravi.naik@okaxis' });
    expect(res.status).toBe(409);
  });

  it('posts a task and suggests the nearby worker', async () => {
    await customer.http.patch('/v1/me', { displayName: 'Anita' });
    const posted = await customer.http.post('/v1/tasks', {
      categorySlug: 'plumber',
      title: 'Kitchen sink leaking',
      location: TASK_PIN,
      budgetPaise: 80_000,
      scheduledFor: new Date('2026-12-21T06:00:00Z').toISOString(),
    });
    expect(posted.status).toBe(201);
    taskId = posted.body.id;

    const suggested = await customer.http.get(`/v1/tasks/${taskId}/suggested-workers`);
    expect(suggested.status).toBe(200);
    expect(suggested.body.items).toHaveLength(1);
    expect(suggested.body.items[0]).toMatchObject({ workerId: worker.user.id, distanceKm: 0.9 });
  });

  it('offers the task and the worker accepts', async () => {
    const offered = await customer.http.post(`/v1/tasks/${taskId}/offers`, {
      workerIds: [worker.user.id],
    });
    expect(offered.status).toBe(200);

    const inbox = await worker.http.get('/v1/offers');
    expect(inbox.body.items).toHaveLength(1);
    const offerId = inbox.body.items[0].offer.id;

    const accepted = await worker.http.post(`/v1/offers/${offerId}/accept`);
    expect(accepted.body).toMatchObject({ status: 'assigned', assignedWorkerId: worker.user.id });

    const again = await worker.http.post(`/v1/offers/${offerId}/accept`);
    expect(again.status).toBe(422);
  });

  it('starts and finishes the job with the customer codes', async () => {
    const codes = await customer.http.get(`/v1/tasks/${taskId}/codes`);
    expect(codes.body.startCode).toMatch(/^\d{4}$/);
    const workerCannotSee = await worker.http.get(`/v1/tasks/${taskId}/codes`);
    expect(workerCannotSee.status).toBe(403);

    const wrong = await worker.http.post(`/v1/tasks/${taskId}/start`, {
      code: codes.body.startCode === '0000' ? '1111' : '0000',
    });
    expect(wrong.status).toBe(422);

    t.clock.set(new Date('2026-12-21T06:05:00Z'));
    const started = await worker.http.post(`/v1/tasks/${taskId}/start`, {
      code: codes.body.startCode,
      location: { lat: 15.491, lng: 73.8279 },
    });
    expect(started.body.status).toBe('in_progress');

    const finishCode = deriveJobCode(TEST_CONFIG.HASH_PEPPER, taskId, worker.user.id, 'finish');
    expect((await customer.http.get(`/v1/tasks/${taskId}/codes`)).body.finishCode).toBe(finishCode);
    const done = await worker.http.post(`/v1/tasks/${taskId}/complete`, { code: finishCode });
    expect(done.body.status).toBe('completed');
  });

  it('records the UPI payment and the worker confirms it', async () => {
    const instructions = await customer.http.get(`/v1/tasks/${taskId}/payment-instructions`);
    expect(instructions.body.upiLink).toContain('upi://pay?pa=ravi.naik%40okaxis');

    const bad = await customer.http.post(`/v1/tasks/${taskId}/payment`, {
      amountPaise: 80_000,
      upiReference: '12345',
    });
    expect(bad.status).toBe(400);

    const paid = await customer.http.post(`/v1/tasks/${taskId}/payment`, {
      amountPaise: 80_000,
      upiReference: '412345678901',
    });
    expect(paid.status).toBe(201);
    expect(paid.body.status).toBe('reported');

    const confirmed = await worker.http.post(`/v1/tasks/${taskId}/payment/confirm`, {
      received: true,
    });
    expect(confirmed.body.payment.status).toBe('confirmed');
  });

  it('keeps ratings blind until both sides rate, then closes the task and awards Karma', async () => {
    const r1 = await customer.http.post(`/v1/tasks/${taskId}/ratings`, {
      stars: 5,
      tags: ['on_time', 'bogus'],
    });
    expect(r1.status).toBe(201);
    expect(r1.body.tags).toEqual(['on_time']);

    const workerView = await worker.http.get(`/v1/tasks/${taskId}/ratings`);
    expect(workerView.body.items[0].hidden).toBe(true);

    await worker.http.post(`/v1/tasks/${taskId}/ratings`, { stars: 5 });
    const revealed = await worker.http.get(`/v1/tasks/${taskId}/ratings`);
    expect(revealed.body.items.every((r: { hidden: boolean }) => !r.hidden)).toBe(true);

    const task = await customer.http.get(`/v1/tasks/${taskId}`);
    expect(task.body.task.status).toBe('closed');

    const karma = await worker.http.get('/v1/me/karma');
    // First-time payer rates with weight 0.3: 50 x 1.0 (Rs 800) x 0.3 = 15, plus 5 on-time bonus.
    expect(karma.body.score).toBe(20);
    expect(karma.body.events.map((e: { source: string }) => e.source).sort()).toEqual([
      'job',
      'on_time',
    ]);
  });

  it('shows a public Karma card without private data', async () => {
    const card = await signInAs(t, '+919800000003').then((s) =>
      s.http.get(`/v1/public/workers/${worker.user.id}`),
    );
    expect(card.status).toBe(200);
    expect(card.body).toMatchObject({
      displayName: 'Ravi Naik',
      karma: { score: 20, band: 'new' },
      passport: { lifetimePaidJobs: 1, averageStars: 5 },
    });
    expect(JSON.stringify(card.body)).not.toContain('+9198');
    expect(JSON.stringify(card.body)).not.toContain('okaxis');
  });

  it('decays Karma out of the 30-day window but keeps the Work Passport', async () => {
    t.clock.advance(31 * DAY_MS);
    const karma = await worker.http.get('/v1/me/karma');
    expect(karma.body.score).toBe(0);
    const passport = await worker.http.get('/v1/me/passport');
    expect(passport.body.lifetimePaidJobs).toBe(1);
    expect(passport.body.lifetimeEarnedPaise).toBe(80_000);
  });

  it('penalises a no-show and reopens the task', async () => {
    const posted = await customer.http.post('/v1/tasks', {
      categorySlug: 'plumber',
      title: 'Bathroom tap',
      location: TASK_PIN,
      budgetPaise: 50_000,
      scheduledFor: new Date(t.clock.now().getTime() + HOUR_MS).toISOString(),
    });
    const id = posted.body.id;
    await customer.http.post(`/v1/tasks/${id}/offers`, { workerIds: [worker.user.id] });
    const offerId = (await worker.http.get('/v1/offers')).body.items[0].offer.id;
    await worker.http.post(`/v1/offers/${offerId}/accept`);

    const early = await customer.http.post(`/v1/tasks/${id}/no-show`);
    expect(early.status).toBe(422);

    t.clock.advance(2 * HOUR_MS);
    const reported = await customer.http.post(`/v1/tasks/${id}/no-show`);
    expect(reported.body).toMatchObject({ status: 'open', assignedWorkerId: null });
    const events = (await worker.http.get('/v1/me/karma')).body.events;
    expect(events[0]).toMatchObject({ source: 'no_show', points: -15 });
  });
});
