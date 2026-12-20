import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, staffAccounts } from '../../src/infrastructure/database/schema/index.js';
import {
  bootstrapFirstOwner,
  createInvite,
} from '../../src/modules/staff/application/staff-auth.js';
import { totp } from '../../src/modules/staff/domain/totp.js';
import {
  makeCustomer,
  makeStaff,
  makeWorker,
  runPaidRatedJob,
  STAFF_PASSWORD,
  type StaffSession,
} from '../support/scenario.js';
import { client, createTestApp, type TestApp } from '../support/test-app.js';

describe('admin portal (staff accounts, separate from app users)', () => {
  let t: TestApp;
  let owner: StaffSession;

  beforeAll(async () => {
    t = await createTestApp();
    owner = await makeStaff(t, 'founder@kredit.test');
  });
  afterAll(() => t.close());

  const login = (email: string, secret: string, overrides: Record<string, string> = {}) =>
    client(t).post('/admin/v1/auth/login', {
      email,
      password: STAFF_PASSWORD,
      totpCode: totp(secret, t.clock.now()),
      ...overrides,
    });

  it('has no sign-up route anywhere', async () => {
    for (const url of ['/admin/v1/auth/signup', '/admin/v1/auth/register', '/admin/v1/team']) {
      const res = await client(t).post(url, { email: 'x@y.z', password: STAFF_PASSWORD });
      expect([401, 404]).toContain(res.status);
    }
    const spec = await t.app.inject({ method: 'GET', url: '/docs/json' });
    const paths = Object.keys(spec.json().paths as object);
    expect(paths.filter((p) => /sign-?up|register/i.test(p))).toEqual([]);
    // The only unauthenticated admin routes are sign-in and invite links.
    const open = paths.filter((p) => p.startsWith('/admin/v1/'));
    expect(open).toContain('/admin/v1/auth/login');
  });

  it('signs in with password plus authenticator code, and refuses a replayed code', async () => {
    t.clock.advance(31_000);
    const ok = await login(owner.email, owner.secret);
    expect(ok.status).toBe(200);
    expect(ok.body.staff.role).toBe('owner');
    expect(ok.body.staff.permissions).toContain('team.manage');

    const replay = await login(owner.email, owner.secret);
    expect(replay.status).toBe(401);

    t.clock.advance(31_000);
    const wrongPassword = await login(owner.email, owner.secret, {
      password: 'not the password!!',
    });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.detail).toBe('Email, password or code is wrong');
    const unknown = await login('nobody@kredit.test', owner.secret);
    expect(unknown.body.detail).toBe('Email, password or code is wrong');
  });

  it('locks an account for 15 minutes after five wrong tries', async () => {
    const victim = await makeStaff(t, 'ops-lock@kredit.test', 'ops', owner);
    for (let i = 0; i < 5; i++) {
      await login(victim.email, victim.secret, { totpCode: '000000' });
    }
    t.clock.advance(31_000);
    const locked = await login(victim.email, victim.secret);
    expect(locked.status).toBe(429);
    t.clock.advance(16 * 60_000);
    expect((await login(victim.email, victim.secret)).status).toBe(200);
  });

  it('never accepts an app token on the admin API, or a staff token on the app API', async () => {
    const user = await makeCustomer(t, '+919855500001');
    expect((await user.http.get('/admin/v1/dashboard')).status).toBe(401);
    expect((await owner.http.get('/v1/me')).status).toBe(401);
  });

  it('invites a teammate with a one-time link and enforces role permissions', async () => {
    const support = await makeStaff(t, 'support@kredit.test', 'support', owner);
    expect((await support.http.get('/admin/v1/dashboard')).status).toBe(200);
    expect((await support.http.get('/admin/v1/team')).status).toBe(403);
    expect(
      (await support.http.post('/admin/v1/team/invites', { email: 'a@b.co', role: 'owner' }))
        .status,
    ).toBe(403);

    const worker = await makeWorker(t, '+919855500002');
    const unmask = await support.http.post(`/admin/v1/users/${worker.user.id}/unmask`, {
      field: 'phone',
      reason: 'Calling about a dispute',
    });
    expect(unmask.status).toBe(403);

    // The invite link works only once.
    const invite = await owner.http.post('/admin/v1/team/invites', {
      email: 'viewer@kredit.test',
      role: 'viewer',
    });
    const token = String(invite.body.url).split('/invite/')[1]!;
    expect(invite.body.token).toBeUndefined();
    const info = await client(t).get(`/admin/v1/invites/${token}`);
    const accept = () =>
      client(t).post(`/admin/v1/invites/${token}/accept`, {
        name: 'Viewer',
        password: STAFF_PASSWORD,
        totpCode: totp(info.body.totpSecret, t.clock.now()),
      });
    expect((await accept()).status).toBe(200);
    expect((await accept()).status).toBe(404);
  });

  it('expires invite links after 24 hours and checks password strength', async () => {
    const weak = await createInvite(t.ctx, null, { email: 'weak@kredit.test', role: 'owner' });
    const info = await client(t).get(`/admin/v1/invites/${weak.token}`);
    const res = await client(t).post(`/admin/v1/invites/${weak.token}/accept`, {
      name: 'Weak',
      password: 'short',
      totpCode: totp(info.body.totpSecret, t.clock.now()),
    });
    expect(res.status).toBe(400);

    const late = await createInvite(t.ctx, null, { email: 'late@kredit.test', role: 'owner' });
    t.clock.advance(25 * 3_600_000);
    expect((await client(t).get(`/admin/v1/invites/${late.token}`)).status).toBe(404);
  });

  it('masks personal data, and logs every unmask with its reason', async () => {
    t.clock.advance(31_000);
    owner = { ...owner, ...(await relogin(owner)) };
    const worker = await makeWorker(t, '+919855500003');
    const found = await owner.http.get('/admin/v1/users?q=9855500003');
    expect(found.body.items[0].phone).toBe('98xxxxxx03');

    const detail = await owner.http.get(`/admin/v1/users/${worker.user.id}`);
    expect(detail.body.user.phone).toBe('98xxxxxx03');
    expect(detail.body.worker.upiVpa).toMatch(/^w\d?x+@okhdfc$|^w[0-9]x+@okhdfc$|x+@okhdfc$/);

    const shown = await owner.http.post(`/admin/v1/users/${worker.user.id}/unmask`, {
      field: 'phone',
      reason: 'Verifying identity on a call',
    });
    expect(shown.body.value).toBe('+919855500003');
    const log = await owner.http.get(`/admin/v1/audit?targetId=${worker.user.id}`);
    expect(log.body.items[0]).toMatchObject({
      action: 'user.unmask',
      staffName: 'Staff founder',
      details: { field: 'phone', reason: 'Verifying identity on a call' },
    });
  });

  it('shows pilot numbers on the dashboard', async () => {
    const customer = await makeCustomer(t, '+919855500010');
    const worker = await makeWorker(t, '+919855500011');
    await runPaidRatedJob(t, customer, worker);
    const res = await owner.http.get('/admin/v1/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.activity.tasksPaid30d).toBeGreaterThanOrEqual(1);
    expect(res.body.activity.paidPaise30d).toBeGreaterThanOrEqual(80_000);
    expect(res.body.users.workers).toBeGreaterThanOrEqual(1);
    expect(res.body.jobsByCategory[0]).toMatchObject({ category: 'plumber' });
  });

  it('keeps at least one owner, ends sessions on disable, and signs out instantly', async () => {
    const team = await owner.http.get('/admin/v1/team');
    const owners = team.body.members.filter((m: { role: string }) => m.role === 'owner');
    expect(owners.length).toBeGreaterThan(0);
    const self = await owner.http.post(`/admin/v1/team/${owner.id}/status`, {
      status: 'disabled',
      reason: 'testing',
    });
    expect(self.status).toBe(422);

    const ops = await makeStaff(t, 'ops2@kredit.test', 'ops', owner);
    expect((await ops.http.get('/admin/v1/me')).status).toBe(200);
    await owner.http.post(`/admin/v1/team/${ops.id}/status`, {
      status: 'disabled',
      reason: 'Left',
    });
    expect((await ops.http.get('/admin/v1/me')).status).toBe(401);

    const second = await makeStaff(t, 'ops3@kredit.test', 'ops', owner);
    await second.http.post('/admin/v1/auth/logout');
    expect((await second.http.get('/admin/v1/me')).status).toBe(401);

    const [row] = await t.db.select().from(staffAccounts).where(eq(staffAccounts.id, owner.id));
    expect(row!.totpSecretEnc).not.toContain(owner.secret);
    expect(row!.passwordHash.startsWith('scrypt$')).toBe(true);
  });

  it('handles support tickets and data requests from the app with deadlines', async () => {
    const user = await makeCustomer(t, '+919855500020');
    const opened = await user.http.post('/v1/support/tickets', {
      kind: 'data_erasure',
      subject: 'Delete my data',
      body: 'Please delete everything about me.',
    });
    expect(opened.status).toBe(201);
    expect(opened.body.reference).toMatch(/^KR-[A-Z2-9]{6}$/);
    const due = new Date(opened.body.dueAt).getTime() - t.clock.now().getTime();
    expect(due).toBe(30 * 86_400_000);

    const queue = await owner.http.get('/admin/v1/tickets?status=open');
    const ticket = queue.body.items.find((i: { id: string }) => i.id === opened.body.id);
    expect(ticket.kind).toBe('data_erasure');

    await owner.http.post(`/admin/v1/tickets/${ticket.id}/messages`, {
      body: 'Checked the account, payment records must stay for 1 year.',
      internal: true,
    });
    await owner.http.post(`/admin/v1/tickets/${ticket.id}/messages`, {
      body: 'We have deleted your profile. Payment records are kept for 1 year by law.',
      status: 'resolved',
    });
    const mine = await user.http.get(`/v1/support/tickets/${ticket.id}`);
    expect(mine.body.status).toBe('resolved');
    // Internal notes never reach the user.
    expect(mine.body.messages.map((m: { body: string }) => m.body)).toEqual([
      'Please delete everything about me.',
      'We have deleted your profile. Payment records are kept for 1 year by law.',
    ]);
    const other = await makeCustomer(t, '+919855500021');
    expect((await other.http.get(`/v1/support/tickets/${ticket.id}`)).status).toBe(404);
  });

  it('logs WhatsApp requests and records staff actions in the audit log', async () => {
    const logged = await owner.http.post('/admin/v1/tickets', {
      channel: 'whatsapp',
      kind: 'safety',
      subject: 'Worker felt unsafe at a villa',
      body: 'Called in at 9pm, asked us to check the host.',
      contact: '+91 98xxxxxx45',
    });
    expect(logged.status).toBe(201);
    expect(new Date(logged.body.dueAt).getTime() - t.clock.now().getTime()).toBe(86_400_000);
    const audit = await t.db.select().from(auditLog).where(eq(auditLog.targetId, logged.body.id));
    expect(audit[0]?.staffId).toBe(owner.id);
  });

  async function relogin(member: StaffSession) {
    const res = await login(member.email, member.secret);
    if (res.status !== 200) throw new Error(JSON.stringify(res.body));
    return { token: res.body.token as string, http: client(t, res.body.token) };
  }

  it('creates the first owner invite at start-up only while there is no owner', async () => {
    const fresh = await createTestApp();
    try {
      const first = await bootstrapFirstOwner(fresh.ctx, 'Founder@Kredit.test');
      expect(first?.url).toContain('/#/invite/');
      const second = await bootstrapFirstOwner(fresh.ctx, 'founder@kredit.test');
      // A restart issues a new link and the old one stops working.
      expect((await client(fresh).get(`/admin/v1/invites/${first!.token}`)).status).toBe(404);
      expect((await client(fresh).get(`/admin/v1/invites/${second!.token}`)).status).toBe(200);
      await makeStaff(fresh, 'someone@kredit.test');
      expect(await bootstrapFirstOwner(fresh.ctx, 'founder@kredit.test')).toBeNull();
    } finally {
      await fresh.close();
    }
  });
});
