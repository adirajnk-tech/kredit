import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, createTestApp, signInAs, type TestApp } from '../support/test-app.js';

describe('authentication and sessions', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('creates the account on first sign-in and reuses it after', async () => {
    const first = await client(t).post('/v1/auth/sign-in', { idToken: 'dev:98111 22233' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      isNewUser: true,
      user: { phone: '+919811122233', roles: ['customer'] },
    });
    const second = await client(t).post('/v1/auth/sign-in', { idToken: 'dev:+919811122233' });
    expect(second.body).toMatchObject({ isNewUser: false, user: { id: first.body.user.id } });
  });

  it('rejects bad tokens and missing auth with problem documents', async () => {
    const bad = await client(t).post('/v1/auth/sign-in', { idToken: 'not-a-dev-token' });
    expect(bad.status).toBe(401);
    expect(bad.body).toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    const anon = await client(t).get('/v1/me');
    expect(anon.status).toBe(401);
    const garbage = await client(t, 'garbage').get('/v1/me');
    expect(garbage.status).toBe(401);
  });

  it('rotates refresh tokens and revokes the family when an old token is reused', async () => {
    const s = await signInAs(t, '+919811100001');
    const r1 = await client(t).post('/v1/auth/refresh', { refreshToken: s.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.refreshToken).not.toBe(s.refreshToken);

    const reuse = await client(t).post('/v1/auth/refresh', { refreshToken: s.refreshToken });
    expect(reuse.status).toBe(401);
    // The legitimate newer token is now revoked too.
    const after = await client(t).post('/v1/auth/refresh', { refreshToken: r1.body.refreshToken });
    expect(after.status).toBe(401);
  });

  it('signs out a session', async () => {
    const s = await signInAs(t, '+919811100002');
    const out = await s.http.post('/v1/auth/sign-out', { refreshToken: s.refreshToken });
    expect(out.status).toBe(204);
    const refresh = await client(t).post('/v1/auth/refresh', { refreshToken: s.refreshToken });
    expect(refresh.status).toBe(401);
  });

  it('deletes an account and erases personal data', async () => {
    const s = await signInAs(t, '+919811100003');
    await s.http.patch('/v1/me', { displayName: 'To Delete' });
    expect((await s.http.delete('/v1/me')).status).toBe(204);
    expect((await s.http.get('/v1/me')).status).toBe(404);
    const again = await client(t).post('/v1/auth/sign-in', { idToken: 'dev:+919811100003' });
    expect(again.body.isNewUser).toBe(true);
  });

  it('validates input with field-level issues', async () => {
    const s = await signInAs(t, '+919811100004');
    const res = await s.http.patch('/v1/me', { displayName: 'x', language: 'fr' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.details.issues.length).toBeGreaterThan(0);
  });

  it('signs the app in through the website with a one-time PKCE code', async () => {
    const { createHash, randomBytes } = await import('node:crypto');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const web = client(t);

    const start = await web.post('/v1/auth/handoff', {
      idToken: 'dev:+919811100001',
      codeChallenge: challenge,
    });
    expect(start.status).toBe(200);
    expect(start.body.expiresInSeconds).toBe(120);
    expect(JSON.stringify(start.body)).not.toContain('9811100001');

    // Another app that caught the link but lacks the verifier gets nothing, and the code is spent.
    const stolen = await web.post('/v1/auth/handoff/redeem', {
      code: start.body.code,
      codeVerifier: randomBytes(32).toString('base64url'),
    });
    expect(stolen.status).toBe(400);
    const replay = await web.post('/v1/auth/handoff/redeem', {
      code: start.body.code,
      codeVerifier: verifier,
    });
    expect(replay.status).toBe(401);

    const again = await web.post('/v1/auth/handoff', {
      idToken: 'dev:+919811100001',
      codeChallenge: challenge,
    });
    const app = await web.post('/v1/auth/handoff/redeem', {
      code: again.body.code,
      codeVerifier: verifier,
      device: { fingerprint: 'handoff-device-1', platform: 'android' },
    });
    expect(app.status).toBe(200);
    expect(app.body.user.phone).toBe('+919811100001');
    expect(app.body.refreshToken).toBeTruthy();

    // Codes expire after two minutes.
    const late = await web.post('/v1/auth/handoff', {
      idToken: 'dev:+919811100001',
      codeChallenge: challenge,
    });
    t.clock.advance(121_000);
    const expired = await web.post('/v1/auth/handoff/redeem', {
      code: late.body.code,
      codeVerifier: verifier,
    });
    expect(expired.status).toBe(401);
  });
});
