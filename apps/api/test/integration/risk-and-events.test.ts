import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { locationPings } from '../../src/infrastructure/database/schema/index.js';
import { checkInCode } from '../../src/modules/events/domain/event.js';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../src/shared/domain/clock.js';
import {
  makeCustomer,
  makeStaff,
  makeWorker,
  PANAJI,
  reloginStaff,
  runPaidRatedJob,
} from '../support/scenario.js';
import { client, createTestApp, signInAs, TEST_CONFIG, type TestApp } from '../support/test-app.js';

const MAPUSA = { lat: 15.5937, lng: 73.8142 };

async function postTask(
  t: TestApp,
  customer: Awaited<ReturnType<typeof makeCustomer>>,
  extra = {},
) {
  return customer.http.post('/v1/tasks', {
    categorySlug: 'plumber',
    title: 'Fix tap',
    location: PANAJI,
    budgetPaise: 60_000,
    scheduledFor: new Date(t.clock.now().getTime() + HOUR_MS).toISOString(),
    ...extra,
  });
}

describe('fraud and risk engine', () => {
  let t: TestApp;
  let admin: Awaited<ReturnType<typeof makeStaff>>;
  beforeAll(async () => {
    t = await createTestApp(new Date('2026-11-01T04:30:00Z'));
    admin = await makeStaff(t, 'owner099@kredit.test');
  });
  afterAll(() => t.close());

  it('holds a worker whose GPS jumps 11 km in 2 minutes, hides them, and lets an admin review', async () => {
    const worker = await makeWorker(t, '+919833300001');
    const customer = await makeCustomer(t, '+919833300002');
    await worker.http.post('/v1/me/location', { ...PANAJI, accuracyM: 12 });
    t.clock.advance(2 * MINUTE_MS);
    const jump = await worker.http.post('/v1/me/location', { ...MAPUSA, accuracyM: 12 });
    expect(jump.body.riskTier).toBe('hold');

    const task = await postTask(t, customer);
    const suggested = await customer.http.get(`/v1/tasks/${task.body.id}/suggested-workers`);
    expect(suggested.body.items.map((w: { workerId: string }) => w.workerId)).not.toContain(
      worker.user.id,
    );

    const risk = await admin.http.get(`/admin/v1/users/${worker.user.id}/risk`);
    expect(risk.body).toMatchObject({ tier: 'hold', karmaFrozen: true });
    expect(risk.body.flags[0]).toMatchObject({ rule: 'impossible_travel', severity: 'high' });

    await admin.http.post(`/admin/v1/flags/${risk.body.flags[0].id}/review`, {
      status: 'dismissed',
    });
    await admin.http.post(`/admin/v1/users/${worker.user.id}/karma-freeze`, {
      frozen: false,
      reason: 'GPS glitch',
    });
    const after = await admin.http.get(`/admin/v1/users/${worker.user.id}/risk`);
    expect(after.body).toMatchObject({ tier: 'clear', karmaFrozen: false });
  });

  it('flags mock-location apps', async () => {
    const worker = await makeWorker(t, '+919833300011');
    const res = await worker.http.post('/v1/me/location', { ...PANAJI, mocked: true });
    expect(res.body.riskTier).toBe('hold');
  });

  it('erases the location trail when a worker deletes their account', async () => {
    const worker = await makeWorker(t, '+919833300015');
    await worker.http.post('/v1/me/location', { ...PANAJI, accuracyM: 10 });
    const count = async () =>
      (
        await t.db
          .select({ id: locationPings.id })
          .from(locationPings)
          .where(eq(locationPings.userId, worker.user.id))
      ).length;
    expect(await count()).toBeGreaterThan(0);
    expect((await worker.http.delete('/v1/me')).status).toBe(204);
    expect(await count()).toBe(0);
  });

  it('flags a start far from the task and a job finished in 2 minutes', async () => {
    const worker = await makeWorker(t, '+919833300021');
    const customer = await makeCustomer(t, '+919833300022');
    const task = await postTask(t, customer, { budgetPaise: 80_000 });
    await customer.http.post(`/v1/tasks/${task.body.id}/offers`, { workerIds: [worker.user.id] });
    const offerId = (await worker.http.get('/v1/offers')).body.items[0].offer.id;
    await worker.http.post(`/v1/offers/${offerId}/accept`);
    const codes = await customer.http.get(`/v1/tasks/${task.body.id}/codes`);
    await worker.http.post(`/v1/tasks/${task.body.id}/start`, {
      code: codes.body.startCode,
      location: { lat: 15.505, lng: 73.8278 }, // about 1.6 km away
    });
    t.clock.advance(2 * MINUTE_MS);
    const finish = (await customer.http.get(`/v1/tasks/${task.body.id}/codes`)).body.finishCode;
    await worker.http.post(`/v1/tasks/${task.body.id}/complete`, { code: finish });
    await customer.http.post(`/v1/tasks/${task.body.id}/payment`, {
      amountPaise: 80_000,
      upiReference: '512345678901',
    });
    await worker.http.post(`/v1/tasks/${task.body.id}/payment/confirm`, { received: true });

    const risk = await admin.http.get(`/admin/v1/users/${worker.user.id}/risk`);
    expect(risk.body.flags.map((f: { rule: string }) => f.rule).sort()).toEqual([
      'job_too_fast',
      'start_far_from_task',
    ]);
    expect(risk.body.tier).toBe('hold');
  });

  it('finds a collusion ring in the nightly job', async () => {
    const [a, b, c] = await Promise.all(
      ['+919833300031', '+919833300032', '+919833300033'].map((p) => makeWorker(t, p)),
    );
    t.clock.advance(15 * DAY_MS);
    for (const [cust, work] of [
      [a, b],
      [a, b],
      [b, c],
      [b, c],
      [c, a],
      [c, a],
    ] as const) {
      await runPaidRatedJob(t, cust!, work!, 5);
    }
    const res = await t.app.inject({
      method: 'POST',
      url: '/internal/jobs/detect-collusion',
      headers: { 'x-cron-secret': TEST_CONFIG.CRON_SECRET! },
    });
    expect(res.json().rings).toBe(1);
    admin = await reloginStaff(t, admin);
    for (const member of [a, b, c]) {
      const risk = await admin.http.get(`/admin/v1/users/${member!.user.id}/risk`);
      expect(risk.body.flags.some((f: { rule: string }) => f.rule === 'collusion_ring')).toBe(true);
      expect(risk.body.tier).toBe('hold');
    }
  });

  it('shows the worker the customer’s reputation and the customer plain reasons', async () => {
    const worker = await makeWorker(t, '+919833300041');
    const customer = await makeCustomer(t, '+919833300042');
    const task = await postTask(t, customer);
    const suggested = await customer.http.get(`/v1/tasks/${task.body.id}/suggested-workers`);
    const mine = suggested.body.items.find(
      (w: { workerId: string }) => w.workerId === worker.user.id,
    );
    // Plain reasons only: the ranking formula is never sent to the app.
    expect(mine.scoreBreakdown).toBeUndefined();
    expect(mine.matchScore).toBeUndefined();
    expect(mine.reasons).toEqual(expect.arrayContaining(['Very close to you']));
    await customer.http.post(`/v1/tasks/${task.body.id}/offers`, { workerIds: [worker.user.id] });
    const offers = await worker.http.get('/v1/offers');
    expect(offers.body.items[0].customer).toMatchObject({
      displayName: 'Customer 0042',
      ratingsCount: 0,
      rating: 4,
    });
    expect(
      t.notifier.sent.some(
        (n) => n.userId === worker.user.id && n.notification.title === 'New job near you',
      ),
    ).toBe(true);
  });
});

describe('community events', () => {
  let t: TestApp;
  let leader: Awaited<ReturnType<typeof signInAs>>;
  const start = new Date('2026-12-27T04:00:00Z');

  beforeAll(async () => {
    t = await createTestApp(new Date('2026-12-21T04:00:00Z'));
    const admin = await makeStaff(t, 'owner099@kredit.test');
    leader = await makeCustomer(t, '+919844400001');
    await admin.http.post(`/admin/v1/users/${leader.user.id}/leader`, { leader: true });
    leader = await signInAs(t, '+919844400001');
  });
  afterAll(() => t.close());

  const createEvent = (karmaPerPerson = 20, startsAt = start) =>
    leader.http.post('/v1/events', {
      title: 'Miramar beach clean-up',
      location: PANAJI,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 2 * HOUR_MS).toISOString(),
      capacity: 2,
      karmaPerPerson,
    });

  it('only leaders can create events', async () => {
    const someone = await makeCustomer(t, '+919844400002');
    const res = await someone.http.post('/v1/events', {
      title: 'Nope',
      location: PANAJI,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + HOUR_MS).toISOString(),
      capacity: 5,
      karmaPerPerson: 5,
    });
    expect(res.status).toBe(403);
  });

  it('runs an event: join, capacity, rotating QR check-in with GPS, completion and capped Karma', async () => {
    const event = await createEvent();
    expect(event.status).toBe(201);
    const id = event.body.id;
    const [v1, v2, v3] = await Promise.all(
      ['+919844400011', '+919844400012', '+919844400013'].map((p) => makeCustomer(t, p)),
    );
    expect((await v1!.http.post(`/v1/events/${id}/join`)).status).toBe(200);
    expect((await v2!.http.post(`/v1/events/${id}/join`)).status).toBe(200);
    expect((await v3!.http.post(`/v1/events/${id}/join`)).body.details.rule).toBe('event_full');

    const nearby = await v3!.http.get(`/v1/events?lat=${PANAJI.lat}&lng=${PANAJI.lng}&radiusKm=5`);
    expect(nearby.body.items.map((e: { id: string }) => e.id)).toContain(id);

    t.clock.set(new Date(start.getTime() + 5 * MINUTE_MS));
    expect((await v1!.http.get(`/v1/events/${id}/codes`)).status).toBe(403);
    const codes = (await leader.http.get(`/v1/events/${id}/codes`)).body;

    const far = await v1!.http.post(`/v1/events/${id}/check-in`, {
      code: codes.checkIn,
      location: MAPUSA,
    });
    expect(far.body.details.rule).toBe('too_far');
    const wrong = await v1!.http.post(`/v1/events/${id}/check-in`, {
      code: 'ABCDEF1234',
      location: PANAJI,
    });
    expect(wrong.body.details.rule).toBe('wrong_code');

    for (const v of [v1, v2]) {
      const res = await v!.http.post(`/v1/events/${id}/check-in`, {
        code: codes.checkIn,
        location: PANAJI,
      });
      expect(res.body.checkedInAt).not.toBeNull();
    }
    t.clock.advance(90 * MINUTE_MS);
    const outCode = checkInCode(TEST_CONFIG.HASH_PEPPER, id, t.clock.now(), 'out');
    await v1!.http.post(`/v1/events/${id}/check-in`, {
      code: outCode,
      location: PANAJI,
      direction: 'out',
    });
    // v2 never checks out, so does not earn Karma.

    const done = await leader.http.post(`/v1/events/${id}/complete`, { absentUserIds: [] });
    expect(done.body).toMatchObject({ attendees: 2, awarded: 1, event: { status: 'completed' } });
    const karma = await v1!.http.get('/v1/me/karma');
    expect(karma.body.events[0]).toMatchObject({ source: 'event', points: 20 });

    // Two more events in the same month: 20 + 20 + 10 = 50 cap.
    for (const expected of [20, 10]) {
      const e2 = await createEvent(20, new Date(t.clock.now().getTime() + DAY_MS));
      await v1!.http.post(`/v1/events/${e2.body.id}/join`);
      t.clock.set(new Date(new Date(e2.body.startsAt).getTime() + 5 * MINUTE_MS));
      const c = (await leader.http.get(`/v1/events/${e2.body.id}/codes`)).body;
      await v1!.http.post(`/v1/events/${e2.body.id}/check-in`, {
        code: c.checkIn,
        location: PANAJI,
      });
      await v1!.http.post(`/v1/events/${e2.body.id}/check-in`, {
        code: c.checkOut,
        location: PANAJI,
        direction: 'out',
      });
      await leader.http.post(`/v1/events/${e2.body.id}/complete`, {});
      const latest = (await v1!.http.get('/v1/me/karma')).body.events[0];
      expect(latest.points).toBe(expected);
    }
  });
});

describe('uploads', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('issues signed upload URLs and only accepts our own photo URLs on tasks', async () => {
    const customer = await makeCustomer(t, '+919855500001');
    const ticket = await customer.http.post('/v1/uploads', {
      purpose: 'task_photo',
      contentType: 'image/jpeg',
    });
    expect(ticket.body.publicUrl).toMatch(/^https:\/\/storage\.test\/task_photo\/.+\.jpeg$/);
    const bad = await customer.http.post('/v1/uploads', {
      purpose: 'task_photo',
      contentType: 'application/pdf',
    });
    expect(bad.status).toBe(400);

    const foreign = await postTask(t, customer, { photoUrls: ['https://evil.example/x.jpg'] });
    expect(foreign.status).toBe(400);
    const ok = await postTask(t, customer, { photoUrls: [ticket.body.publicUrl] });
    expect(ok.body.photoUrls).toEqual([ticket.body.publicUrl]);
  });

  it('refuses anonymous uploads', async () => {
    expect(
      (await client(t).post('/v1/uploads', { purpose: 'task_photo', contentType: 'image/png' }))
        .status,
    ).toBe(401);
  });
});
