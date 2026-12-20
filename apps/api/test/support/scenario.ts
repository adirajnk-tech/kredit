import { eq, sql } from 'drizzle-orm';
import { users } from '../../src/infrastructure/database/schema/index.js';
import { deriveJobCode } from '../../src/modules/jobs/domain/job-codes.js';
import { signInAs, TEST_CONFIG, type TestApp } from './test-app.js';

export const PANAJI = { lat: 15.4909, lng: 73.8278 };

let utrCounter = 100_000_000_000;
export const nextUtr = () => String(++utrCounter);

export async function makeWorker(
  t: TestApp,
  phone: string,
  opts: { fingerprint?: string; upi?: string } = {},
) {
  const w = await signInAs(t, phone, opts.fingerprint);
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

export async function makeCustomer(t: TestApp, phone: string, fingerprint?: string) {
  const c = await signInAs(t, phone, fingerprint);
  await c.http.patch('/v1/me', { displayName: `Customer ${phone.slice(-4)}` });
  return c;
}

export async function makeAdmin(t: TestApp, phone: string) {
  const a = await signInAs(t, phone);
  await t.db
    .update(users)
    .set({ roles: sql`ARRAY['customer','admin']::text[]` })
    .where(eq(users.id, a.user.id));
  // Sign in again so the access token carries the admin role.
  return signInAs(t, phone);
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
