import { randomUUID } from 'node:crypto';
import { deriveJobCode } from '../../src/modules/jobs/domain/job-codes.js';
import { createInvite } from '../../src/modules/staff/application/staff-auth.js';
import { totp } from '../../src/modules/staff/domain/totp.js';
import { client, signInAs, TEST_CONFIG, type TestApp } from './test-app.js';

export const PANAJI = { lat: 15.4909, lng: 73.8278 };

let utrCounter = 100_000_000_000;
export const nextUtr = () => String(++utrCounter);

export async function makeWorker(
  t: TestApp,
  phone: string,
  opts: { fingerprint?: string; upi?: string; verified?: boolean } = {},
) {
  const w = await signInAs(t, phone, opts.fingerprint);
  // Most scenarios run many jobs, so workers start with an approved selfie unless asked not to.
  if (opts.verified !== false) await approveSelfie(t, w.user.id);
  await w.http.patch('/v1/me', { displayName: `Worker ${phone.slice(-4)}` });
  await w.http.put('/v1/me/worker-profile', {
    skills: ['plumber', 'electrician'],
    radiusKm: 10,
    location: { lat: PANAJI.lat + 0.005, lng: PANAJI.lng },
    upiVpa: opts.upi ?? `w${phone.slice(-6)}@okhdfc`,
  });
  await w.http.put('/v1/me/availability', { isAvailable: true });
  return w;
}

/** Writes an approved selfie check straight to the database (test shortcut for staff review). */
export async function approveSelfie(t: TestApp, userId: string) {
  const now = t.clock.now();
  await t.ctx.repos.verifications.create({
    id: randomUUID(),
    userId,
    kind: 'selfie',
    status: 'approved',
    evidenceUrl: null,
    reference: null,
    note: 'test',
    reviewedAt: now,
    expiresAt: null,
    createdAt: now,
  });
}

export async function makeCustomer(t: TestApp, phone: string, fingerprint?: string) {
  const c = await signInAs(t, phone, fingerprint);
  await c.http.patch('/v1/me', { displayName: `Customer ${phone.slice(-4)}` });
  return c;
}

type Party = Awaited<ReturnType<typeof signInAs>>;

/** Runs a task from posting to `completed` and returns its id. */
export async function runJobToCompletion(
  t: TestApp,
  customer: Party,
  worker: Party,
  budgetPaise = 80_000,
) {
  const posted = await customer.http.post('/v1/tasks', {
    categorySlug: 'plumber',
    title: 'Fix a leak',
    location: PANAJI,
    budgetPaise,
    scheduledFor: new Date(t.clock.now().getTime() + 60_000).toISOString(),
  });
  if (posted.status !== 201) throw new Error(JSON.stringify(posted.body));
  const taskId = posted.body.id as string;
  const offered = await customer.http.post(`/v1/tasks/${taskId}/offers`, {
    workerIds: [worker.user.id],
  });
  if (offered.status !== 200) throw new Error(JSON.stringify(offered.body));
  const offer = (await worker.http.get('/v1/offers')).body.items.find(
    (o: { offer: { taskId: string } }) => o.offer.taskId === taskId,
  );
  await worker.http.post(`/v1/offers/${offer.offer.id}/accept`);
  const code = (p: 'start' | 'finish') =>
    deriveJobCode(TEST_CONFIG.HASH_PEPPER, taskId, worker.user.id, p);
  await worker.http.post(`/v1/tasks/${taskId}/start`, { code: code('start') });
  // A realistic job takes time; instant completions are flagged by the fraud rules.
  t.clock.advance(45 * 60_000);
  const done = await worker.http.post(`/v1/tasks/${taskId}/complete`, { code: code('finish') });
  if (done.body.status !== 'completed') throw new Error(JSON.stringify(done.body));
  return taskId;
}

/** Completes, pays, confirms and has the customer rate. */
export async function runPaidRatedJob(
  t: TestApp,
  customer: Party,
  worker: Party,
  stars = 5,
  opts: { payerVpa?: string } = {},
) {
  const taskId = await runJobToCompletion(t, customer, worker);
  await customer.http.post(`/v1/tasks/${taskId}/payment`, {
    amountPaise: 80_000,
    upiReference: nextUtr(),
    payerVpa: opts.payerVpa,
  });
  await worker.http.post(`/v1/tasks/${taskId}/payment/confirm`, { received: true });
  const rated = await customer.http.post(`/v1/tasks/${taskId}/ratings`, { stars });
  if (rated.status !== 201) throw new Error(JSON.stringify(rated.body));
  return taskId;
}

/**
 * Creates an admin portal member the way production does: the first owner through the
 * command-line invite, everyone else invited by an owner through the portal.
 */
export async function makeStaff(
  t: TestApp,
  email: string,
  role: 'owner' | 'ops' | 'support' | 'viewer' = 'owner',
  inviter?: StaffSession,
): Promise<StaffSession> {
  let token: string;
  if (inviter) {
    const res = await inviter.http.post('/admin/v1/team/invites', { email, role });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    token = String(res.body.url).split('/invite/')[1]!;
  } else {
    token = (await createInvite(t.ctx, null, { email, role: 'owner' })).token;
  }
  const invite = await client(t).get(`/admin/v1/invites/${token}`);
  if (invite.status !== 200) throw new Error(JSON.stringify(invite.body));
  const secret = invite.body.totpSecret as string;
  const accepted = await client(t).post(`/admin/v1/invites/${token}/accept`, {
    name: `Staff ${email.split('@')[0]}`,
    password: STAFF_PASSWORD,
    totpCode: totp(secret, t.clock.now()),
  });
  if (accepted.status !== 200) throw new Error(JSON.stringify(accepted.body));
  return {
    id: accepted.body.staff.id as string,
    email,
    secret,
    token: accepted.body.token as string,
    http: client(t, accepted.body.token),
  };
}

export const STAFF_PASSWORD = 'monsoon tea at panjim market';
export interface StaffSession {
  id: string;
  email: string;
  secret: string;
  token: string;
  http: ReturnType<typeof client>;
}

/** Signs a staff member in again (sessions last 8 hours, and tests move the clock by days). */
export async function reloginStaff(t: TestApp, member: StaffSession): Promise<StaffSession> {
  t.clock.advance(31_000); // a fresh authenticator step, since codes cannot be reused
  const res = await client(t).post('/admin/v1/auth/login', {
    email: member.email,
    password: STAFF_PASSWORD,
    totpCode: totp(member.secret, t.clock.now()),
  });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return { ...member, token: res.body.token, http: client(t, res.body.token) };
}
