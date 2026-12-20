import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/shared/domain/clock.js';
import {
  makeCustomer,
  makeStaff,
  makeWorker,
  nextUtr,
  runJobToCompletion,
  runPaidRatedJob,
} from '../support/scenario.js';
import { client, createTestApp, type TestApp } from '../support/test-app.js';

describe('trust links, anti-gaming, disputes and admin', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp(new Date('2026-11-01T04:30:00Z'));
  });
  afterAll(() => t.close());

  it('ranks a worker hired by one of my contacts with a trust link', async () => {
    const worker = await makeWorker(t, '+919822200001');
    const friend = await makeCustomer(t, '+919822200002');
    await runPaidRatedJob(t, friend, worker, 5);

    const me = await makeCustomer(t, '+919822200003');
    const noConsent = await me.http.put('/v1/me/contacts', { phones: ['98222 00002'] });
    expect(noConsent.status).toBe(422);
    await me.http.post('/v1/me/consents', {
      purpose: 'contacts',
      version: '2026-12',
      granted: true,
    });
    const synced = await me.http.put('/v1/me/contacts', {
      phones: ['98222 00002', 'not a number'],
    });
    expect(synced.body).toMatchObject({ received: 2, matchedFormat: 1, stored: 1 });

    const task = await me.http.post('/v1/tasks', {
      categorySlug: 'plumber',
      title: 'Leak',
      location: { lat: 15.4909, lng: 73.8278 },
      budgetPaise: 60_000,
      scheduledFor: new Date(t.clock.now().getTime() + 3_600_000).toISOString(),
    });
    const suggested = await me.http.get(`/v1/tasks/${task.body.id}/suggested-workers`);
    expect(suggested.body.items[0]).toMatchObject({
      workerId: worker.user.id,
      hiredByContact: true,
    });

    // Withdrawing consent deletes the hashes.
    await me.http.post('/v1/me/consents', {
      purpose: 'contacts',
      version: '2026-12',
      granted: false,
    });
    const after = await me.http.get(`/v1/tasks/${task.body.id}/suggested-workers`);
    expect(after.body.items[0].hiredByContact).toBe(false);
  });

  it('gives no Karma and raises flags when customer and worker share a phone', async () => {
    const worker = await makeWorker(t, '+919822200011', { fingerprint: 'shared-phone' });
    const customer = await makeCustomer(t, '+919822200012', 'shared-phone');
    await runPaidRatedJob(t, customer, worker, 5);

    const karma = await worker.http.get('/v1/me/karma');
    expect(karma.body.score).toBe(0);
    expect(karma.body.events[0].reason).toMatch(/same phone/);
    expect(karma.body.events[0].weights).toBeUndefined();

    const admin = await makeStaff(t, 'owner099@kredit.test');
    const flags = await admin.http.get('/admin/v1/flags?status=open');
    const mine = flags.body.items.filter((f: { userId: string }) =>
      [worker.user.id, customer.user.id].includes(f.userId),
    );
    expect(mine).toHaveLength(2);
    expect(mine[0].rule).toBe('shared_device');
    const reviewed = await admin.http.post(`/admin/v1/flags/${mine[0].id}/review`, {
      status: 'actioned',
    });
    expect(reviewed.body.status).toBe('actioned');
  });

  it('halves Karma for the same pair and zeroes the third job', async () => {
    const worker = await makeWorker(t, '+919822200021');
    const customer = await makeCustomer(t, '+919822200022');
    // Earlier history makes the customer a normal-weight rater.
    t.clock.advance(15 * DAY_MS);
    for (let i = 0; i < 3; i++) await runPaidRatedJob(t, customer, worker, 5);
    const events = (await worker.http.get('/v1/me/karma')).body.events
      .filter((e: { source: string }) => e.source === 'job')
      .map((e: { points: number }) => e.points)
      .reverse();
    // Job 1: first-time payer weight 0.3. Job 2: repeat 0.5. Job 3: repeat 0.
    expect(events).toEqual([15, 25, 0]);
  });

  it('opens a dispute when the worker did not receive the money, and an admin resolves it', async () => {
    const worker = await makeWorker(t, '+919822200031');
    const customer = await makeCustomer(t, '+919822200032');
    const taskId = await runJobToCompletion(t, customer, worker);
    await customer.http.post(`/v1/tasks/${taskId}/payment`, {
      amountPaise: 80_000,
      upiReference: nextUtr(),
    });

    const notReceived = await worker.http.post(`/v1/tasks/${taskId}/payment/confirm`, {
      received: false,
      note: 'Nothing arrived in my account',
    });
    expect(notReceived.body.dispute.kind).toBe('payment_not_received');

    // An app user's token is never accepted by the admin API.
    const nonAdmin = await customer.http.get('/admin/v1/disputes');
    expect(nonAdmin.status).toBe(401);

    const admin = await makeStaff(t, 'owner098@kredit.test');
    const queue = await admin.http.get('/admin/v1/disputes');
    const dispute = queue.body.items.find((d: { taskId: string }) => d.taskId === taskId);
    const resolved = await admin.http.post(`/admin/v1/disputes/${dispute.id}/resolve`, {
      outcome: 'customer_at_fault',
      note: 'UTR did not match any bank record',
      taskStatus: 'cancelled',
    });
    expect(resolved.body).toMatchObject({ status: 'resolved', outcome: 'customer_at_fault' });
    const customerKarma = await customer.http.get('/v1/me/karma');
    expect(customerKarma.body.events[0]).toMatchObject({ source: 'dispute', points: -25 });
    const task = await customer.http.get(`/v1/tasks/${taskId}`);
    expect(task.body).toMatchObject({
      task: { status: 'cancelled' },
      payment: { status: 'rejected' },
    });
  });

  it('refuses a reused UPI reference', async () => {
    const worker = await makeWorker(t, '+919822200041');
    const customer = await makeCustomer(t, '+919822200042');
    const a = await runJobToCompletion(t, customer, worker);
    const b = await runJobToCompletion(t, customer, worker);
    const utr = nextUtr();
    expect(
      (
        await customer.http.post(`/v1/tasks/${a}/payment`, {
          amountPaise: 80_000,
          upiReference: utr,
        })
      ).status,
    ).toBe(201);
    const dup = await customer.http.post(`/v1/tasks/${b}/payment`, {
      amountPaise: 80_000,
      upiReference: utr,
    });
    expect(dup.status).toBe(409);
  });

  it('hides frozen workers from matching', async () => {
    const worker = await makeWorker(t, '+919822200051');
    const customer = await makeCustomer(t, '+919822200052');
    const admin = await makeStaff(t, 'owner097@kredit.test');
    await admin.http.post(`/admin/v1/users/${worker.user.id}/karma-freeze`, {
      frozen: true,
      reason: 'Ring review',
    });
    const task = await customer.http.post('/v1/tasks', {
      categorySlug: 'electrician',
      title: 'Fan not working',
      location: { lat: 15.4909, lng: 73.8278 },
      budgetPaise: 40_000,
      scheduledFor: new Date(t.clock.now().getTime() + 3_600_000).toISOString(),
    });
    const suggested = await customer.http.get(`/v1/tasks/${task.body.id}/suggested-workers`);
    expect(suggested.body.items.map((i: { workerId: string }) => i.workerId)).not.toContain(
      worker.user.id,
    );
    const card = await client(t).get(`/v1/public/workers/${worker.user.id}`);
    expect(card.body.karma.underReview).toBe(true);
  });
});

describe('system endpoints', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('serves health, categories and the OpenAPI document', async () => {
    expect((await client(t).get('/health/live')).body.status).toBe('ok');
    expect((await client(t).get('/health/ready')).body.status).toBe('ok');
    const categories = await client(t).get('/v1/categories');
    expect(categories.body.items.length).toBeGreaterThanOrEqual(25);
    expect(categories.body.items[0].names).toHaveProperty('kok');
    const spec = await client(t).get('/docs/json');
    expect(spec.body.openapi).toMatch(/^3\./);
    expect(Object.keys(spec.body.paths)).toContain('/v1/tasks/{id}/payment');
  });

  it('protects the cron endpoint and expires stale offers', async () => {
    expect((await client(t).post('/internal/jobs/expire-offers')).status).toBe(401);
    const res = await t.app.inject({
      method: 'POST',
      url: '/internal/jobs/expire-offers',
      headers: { 'x-cron-secret': 'test-cron-secret-123' },
    });
    expect(res.json()).toEqual({ expiredOfferTasks: 0, reopenedTasks: 0 });
  });

  it('returns a problem document for unknown routes', async () => {
    const res = await client(t).get('/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
