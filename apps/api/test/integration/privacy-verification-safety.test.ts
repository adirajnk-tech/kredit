import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/shared/domain/clock.js';
import {
  makeCustomer,
  makeStaff,
  makeWorker,
  PANAJI,
  reloginStaff,
  runJobToCompletion,
  runPaidRatedJob,
  type StaffSession,
} from '../support/scenario.js';
import { client, createTestApp, signInAs, TEST_CONFIG, type TestApp } from '../support/test-app.js';

const cron = (t: TestApp, path: string) =>
  t.app.inject({
    method: 'POST',
    url: `/internal/jobs/${path}`,
    headers: { 'x-cron-secret': TEST_CONFIG.CRON_SECRET! },
  });

describe('privacy, verification and safety', () => {
  let t: TestApp;
  let owner: StaffSession;

  beforeAll(async () => {
    t = await createTestApp();
    owner = await makeStaff(t, 'owner@kredit.test');
  });
  afterAll(() => t.close());
  // Tests move the clock by days, so sign the staff member in again before each admin call.
  const admin = async () => {
    owner = await reloginStaff(t, owner);
    return owner.http;
  };

  it('requires an 18+ confirmation before posting or taking jobs', async () => {
    const teen = await signInAs(t, '+919811100001', undefined, { adult: false });
    const blocked = await teen.http.post('/v1/tasks', {
      categorySlug: 'plumber',
      title: 'Fix a tap',
      location: PANAJI,
      budgetPaise: 50_000,
      scheduledFor: new Date(t.clock.now().getTime() + 3_600_000).toISOString(),
    });
    expect(blocked.status).toBe(422);
    expect(blocked.body.details.rule).toBe('age_confirmation_required');

    const young = await teen.http.patch('/v1/me', { birthYear: 2012, confirmAdult: true });
    expect(young.status).toBe(422);
    expect(young.body.details.rule).toBe('under_18');

    const workerProfile = await teen.http.put('/v1/me/worker-profile', { skills: ['plumber'] });
    expect(workerProfile.status).toBe(422);

    const ok = await teen.http.patch('/v1/me', { birthYear: 2000, confirmAdult: true });
    expect(ok.status).toBe(200);
    expect(ok.body.adultConfirmed).toBe(true);
  });

  it('lets a new worker take 3 jobs, then asks for a check; a reviewed selfie unlocks more', async () => {
    const customer = await makeCustomer(t, '+919811100010');
    const worker = await makeWorker(t, '+919811100011', { verified: false });

    const before = await worker.http.get('/v1/me/verification');
    expect(before.body).toMatchObject({ level: 0, badges: ['phone'], jobsLeftBeforeCheck: 3 });

    for (let i = 0; i < 3; i++) {
      await runJobToCompletion(t, customer, worker);
      t.clock.advance(DAY_MS);
    }
    const posted = await customer.http.post('/v1/tasks', {
      categorySlug: 'plumber',
      title: 'Fourth job',
      location: PANAJI,
      budgetPaise: 60_000,
      scheduledFor: new Date(t.clock.now().getTime() + 3_600_000).toISOString(),
    });
    expect(posted.status).toBe(201);
    const offered = await customer.http.post(`/v1/tasks/${posted.body.id}/offers`, {
      workerIds: [worker.user.id],
    });
    expect(offered.status).toBe(200);
    const offerId = offered.body.items[0].id as string;
    const refused = await worker.http.post(`/v1/offers/${offerId}/accept`);
    expect(refused.status).toBe(422);
    expect(refused.body.details.rule).toBe('verification_required');

    const upload = await worker.http.post('/v1/uploads', {
      purpose: 'verification',
      contentType: 'image/jpeg',
    });
    const foreign = await worker.http.post('/v1/me/verification/selfie', {
      photoUrl: 'https://evil.example/me.jpg',
    });
    expect(foreign.status).toBe(400);
    const sent = await worker.http.post('/v1/me/verification/selfie', {
      photoUrl: upload.body.publicUrl,
    });
    expect(sent.status).toBe(201);
    const twice = await worker.http.post('/v1/me/verification/selfie', {
      photoUrl: upload.body.publicUrl,
    });
    expect(twice.status).toBe(409);

    const queue = await (await admin()).get('/admin/v1/verifications');
    const item = queue.body.items.find((v: { userId: string }) => v.userId === worker.user.id);
    expect(item.evidenceUrl).toBe(upload.body.publicUrl);
    const noReason = await (await admin()).post(`/admin/v1/verifications/${item.id}/review`, {
      approve: false,
    });
    expect(noReason.status).toBe(400);
    const approved = await (await admin()).post(`/admin/v1/verifications/${item.id}/review`, {
      approve: true,
    });
    expect(approved.body.status).toBe('approved');

    const after = await worker.http.get('/v1/me/verification');
    expect(after.body).toMatchObject({ level: 1, jobsLeftBeforeCheck: null });
    expect(after.body.badges).toContain('selfie');
    const accepted = await worker.http.post(`/v1/offers/${offerId}/accept`);
    expect(accepted.status).toBe(200);

    const card = await client(t).get(`/v1/public/workers/${worker.user.id}`);
    expect(card.body.verification.badges).toContain('selfie');
  });

  it('records an ID seen in person but never an ID number', async () => {
    const worker = await makeWorker(t, '+919811100020');
    const withNumber = await (await admin()).post(
      `/admin/v1/users/${worker.user.id}/verifications`,
      {
        kind: 'id_seen',
        note: 'Saw Aadhaar 1234 5678 9012 at Mapusa camp',
      },
    );
    expect(withNumber.status).toBe(400);
    const ok = await (await admin()).post(`/admin/v1/users/${worker.user.id}/verifications`, {
      kind: 'id_seen',
      note: 'Saw voter ID in person at Mapusa onboarding camp',
    });
    expect(ok.status).toBe(201);
    const summary = await (await admin()).get(`/admin/v1/users/${worker.user.id}/verifications`);
    expect(summary.body.level).toBe(2);
    const audit = await (await admin()).get('/admin/v1/audit');
    expect(
      audit.body.items.some((a: { action: string }) => a.action === 'verification.id_seen'),
    ).toBe(true);
  });

  it('only lets people with real history vouch, and penalises vouchers when a worker is suspended', async () => {
    const customer = await makeCustomer(t, '+919811100030');
    const senior = await makeWorker(t, '+919811100031');
    const newcomer = await makeWorker(t, '+919811100032', { verified: false });

    const tooEarly = await senior.http.post(`/v1/workers/${newcomer.user.id}/vouch`);
    expect(tooEarly.status).toBe(422);
    expect(tooEarly.body.details.rule).toBe('cannot_vouch_yet');

    // Real history: paid, well-rated jobs for different customers (repeat pairs earn less).
    for (let i = 0; i < 8; i++) {
      const c = i === 0 ? customer : await makeCustomer(t, `+91981110033${i}`);
      await runPaidRatedJob(t, c, senior);
      t.clock.advance(DAY_MS);
    }
    const self = await senior.http.post(`/v1/workers/${senior.user.id}/vouch`);
    expect(self.status).toBe(422);
    const vouched = await senior.http.post(`/v1/workers/${newcomer.user.id}/vouch`);
    expect(vouched.status).toBe(201);
    expect((await senior.http.post(`/v1/workers/${newcomer.user.id}/vouch`)).status).toBe(409);

    const karmaBefore = (await senior.http.get('/v1/me/karma')).body.score;
    const suspended = await (await admin()).post(`/admin/v1/users/${newcomer.user.id}/status`, {
      status: 'suspended',
      reason: 'Took advance payments from customers',
    });
    expect(suspended.status).toBe(200);
    const karmaAfter = (await senior.http.get('/v1/me/karma')).body.score;
    expect(karmaAfter).toBeLessThan(karmaBefore);
    expect((await senior.http.delete(`/v1/workers/${newcomer.user.id}/vouch`)).status).toBe(404);
  });

  it('warns the reader about advance-payment and OTP requests in chat and flags the sender', async () => {
    const customer = await makeCustomer(t, '+919811100040');
    const worker = await makeWorker(t, '+919811100041');
    const taskId = await runJobToCompletion(t, customer, worker);
    const msg = await worker.http.post(`/v1/tasks/${taskId}/messages`, {
      body: 'Please send Rs 500 advance booking fee on GPay first',
    });
    expect(msg.status).toBe(201);
    expect(msg.body.warning).toMatch(/never asks you to pay/i);
    const plain = await customer.http.post(`/v1/tasks/${taskId}/messages`, {
      body: 'Thanks, see you tomorrow',
    });
    expect(plain.body.warning).toBeNull();
    const flags = await (await admin()).get('/admin/v1/flags');
    expect(
      flags.body.items.some(
        (f: { userId: string; rule: string }) =>
          f.userId === worker.user.id && f.rule === 'scam_language',
      ),
    ).toBe(true);
  });

  it('SOS opens an urgent safety request and returns the encrypted emergency contact', async () => {
    const customer = await makeCustomer(t, '+919811100050');
    const bad = await customer.http.put('/v1/me/emergency-contact', {
      contact: { name: 'Mom', phone: '12345' },
    });
    expect(bad.status).toBe(400);
    const set = await customer.http.put('/v1/me/emergency-contact', {
      contact: { name: 'Mom', phone: '98220 12345' },
    });
    expect(set.body).toEqual({ name: 'Mom', phone: '+919822012345' });
    const stored = await t.ctx.repos.users.findById(customer.user.id);
    expect(stored?.emergencyContactEnc).not.toContain('9822012345');

    const sos = await customer.http.post('/v1/me/sos', {
      lat: 15.4909,
      lng: 73.8278,
      accuracyM: 12,
    });
    expect(sos.status).toBe(201);
    expect(sos.body.emergencyNumbers[0].number).toBe('112');
    expect(sos.body.emergencyContact.phone).toBe('+919822012345');
    expect(sos.body.shareMessage).toContain('maps.google.com');
    const again = await customer.http.post('/v1/me/sos', { lat: 15.491, lng: 73.828 });
    expect(again.body.reference).toBe(sos.body.reference);

    const queue = await (await admin()).get('/admin/v1/tickets?kind=safety');
    const ticket = queue.body.items.find(
      (x: { reference: string }) => x.reference === sos.body.reference,
    );
    expect(ticket.subject).toBe('SOS alert');
    expect(new Date(ticket.dueAt).getTime() - t.clock.now().getTime()).toBeLessThanOrEqual(
      15 * 60_000,
    );
  });

  it('exports everything held about the person', async () => {
    const customer = await makeCustomer(t, '+919811100060');
    const worker = await makeWorker(t, '+919811100061');
    await runPaidRatedJob(t, customer, worker);
    const res = await worker.http.get('/v1/me/export');
    expect(res.status).toBe(200);
    expect(res.body.format).toBe('kredit-export-v1');
    expect(res.body.account.phone).toBe('+919811100061');
    expect(res.body.tasksWorked).toHaveLength(1);
    expect(res.body.karmaHistory.length).toBeGreaterThan(0);
    expect(res.body.ratingsReceived[0].stars).toBe(5);
  });

  it('warns accounts unused for three years, then erases them after 30 days', async () => {
    const sleeper = await makeCustomer(t, '+919811100070');
    t.clock.advance(3 * 366 * DAY_MS);
    const active = await makeCustomer(t, '+919811100071');

    const first = (await cron(t, 'sweep-inactive-accounts')).json();
    expect(first.warned).toBeGreaterThan(0);
    expect(first.erased).toBe(0);
    expect((await t.ctx.repos.users.findById(sleeper.user.id))?.inactivityWarnedAt).not.toBeNull();
    expect((await t.ctx.repos.users.findById(active.user.id))?.inactivityWarnedAt).toBeNull();

    t.clock.advance(31 * DAY_MS);
    const second = (await cron(t, 'sweep-inactive-accounts')).json();
    expect(second.erased).toBeGreaterThan(0);
    const erased = await t.ctx.repos.users.findById(sleeper.user.id);
    expect(erased?.status).toBe('deleted');
    expect(erased?.phoneE164).toBeNull();
  });
});
