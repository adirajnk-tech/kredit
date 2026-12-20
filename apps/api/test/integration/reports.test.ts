import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '../../src/shared/domain/clock.js';
import {
  makeCustomer,
  makeStaff,
  makeWorker,
  PANAJI,
  type StaffSession,
} from '../support/scenario.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const MAPUSA = { lat: 15.5937, lng: 73.8142 };

describe('reports and community moderation', () => {
  let t: TestApp;
  let owner: StaffSession;
  let support: StaffSession;
  beforeAll(async () => {
    t = await createTestApp();
    owner = await makeStaff(t, 'owner@kredit.test');
    support = await makeStaff(t, 'support@kredit.test', 'support', owner);
  });
  afterAll(() => t.close());

  const offerRide = (driver: Awaited<ReturnType<typeof makeWorker>>) =>
    driver.http.post('/v1/rides', {
      vehicle: 'car',
      from: { ...PANAJI, label: 'Panaji bus stand' },
      to: { ...MAPUSA, label: 'Mapusa market' },
      departAt: new Date(t.clock.now().getTime() + 2 * HOUR_MS).toISOString(),
      seats: 3,
      costShareOnly: true,
    });

  it('takes one report per person per thing, groups them for staff and lets staff remove a ride', async () => {
    const driver = await makeWorker(t, '+919877700001');
    const ride = (await offerRide(driver)).body;
    const rider = await makeCustomer(t, '+919877700002');
    const booking = await rider.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' });
    expect(booking.status).toBe(201);
    const a = await makeCustomer(t, '+919877700003');
    const b = await makeCustomer(t, '+919877700004');

    const first = await a.http.post('/v1/reports', {
      targetType: 'ride',
      targetId: ride.id,
      reason: 'unsafe',
      details: 'Driver asked for 500 extra',
    });
    expect(first.status).toBe(201);
    expect(first.body.message).toMatch(/Goa team/);
    const again = await a.http.post('/v1/reports', {
      targetType: 'ride',
      targetId: ride.id,
      reason: 'scam',
    });
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect(
      (await b.http.post('/v1/reports', { targetType: 'ride', targetId: ride.id, reason: 'scam' }))
        .status,
    ).toBe(201);

    // Nobody can report their own post, and unknown targets are not found.
    const own = await driver.http.post('/v1/reports', {
      targetType: 'ride',
      targetId: ride.id,
      reason: 'other',
    });
    expect(own.body.details.rule).toBe('own_content');
    const missing = await a.http.post('/v1/reports', {
      targetType: 'skill',
      targetId: '00000000-0000-4000-8000-000000000000',
      reason: 'fake',
    });
    expect(missing.status).toBe(404);

    // Support can see the community page but cannot moderate.
    expect((await support.http.get('/admin/v1/community')).status).toBe(200);
    expect((await support.http.get('/admin/v1/reports')).status).toBe(403);

    const queue = await owner.http.get('/admin/v1/reports');
    expect(queue.status).toBe(200);
    const group = queue.body.items.find((g: { targetId: string }) => g.targetId === ride.id);
    expect(group.reporters).toBe(2);
    expect(group.reasons).toEqual(
      expect.arrayContaining([
        { reason: 'unsafe', count: 1 },
        { reason: 'scam', count: 1 },
      ]),
    );
    expect(group.target.label).toBe('Panaji bus stand → Mapusa market');
    expect(JSON.stringify(group)).not.toContain('+9198777');

    const removed = await owner.http.post('/admin/v1/reports/resolve', {
      targetType: 'ride',
      targetId: ride.id,
      action: 'remove',
      note: 'Asked riders for extra money',
    });
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ resolved: 2, status: 'removed' });
    expect((await t.ctx.repos.rides.findById(ride.id))?.status).toBe('cancelled');
    const bookings = await t.ctx.repos.rides.listBookings(ride.id);
    expect(bookings.every((x) => x.status === 'cancelled')).toBe(true);

    const audit = await owner.http.get(`/admin/v1/audit?targetId=${ride.id}`);
    expect(audit.body.items.map((e: { action: string }) => e.action)).toContain('report.remove');
    const empty = await owner.http.get('/admin/v1/reports');
    expect(
      empty.body.items.find((g: { targetId: string }) => g.targetId === ride.id),
    ).toBeUndefined();
  });

  it('removes a reported review, hides a skill, and only marks reports about a person', async () => {
    const guest = await makeCustomer(t, '+919877700010');
    const reporter = await makeCustomer(t, '+919877700011');
    const added = await guest.http.post('/v1/places', {
      name: 'Calangute Sea Shack',
      kind: 'restaurant',
      location: { lat: 15.5439, lng: 73.7553 },
    });
    const placeId = added.body.place.id;
    const review = await guest.http.post(`/v1/places/${placeId}/reviews`, {
      perspective: 'guest',
      stars: 1,
      comment: 'Owner is a thief',
    });
    expect(review.status).toBeLessThan(300);
    expect(review.body.id).toBeTruthy();
    expect(
      (
        await reporter.http.post('/v1/reports', {
          targetType: 'place_review',
          targetId: review.body.id,
          reason: 'offensive',
        })
      ).status,
    ).toBe(201);
    await owner.http.post('/admin/v1/reports/resolve', {
      targetType: 'place_review',
      targetId: review.body.id,
      action: 'remove',
      note: 'Personal attack',
    });
    const detail = await reporter.http.get(`/v1/places/${placeId}`);
    expect(JSON.stringify(detail.body)).not.toContain('thief');

    const teacher = await makeWorker(t, '+919877700012');
    const listing = await teacher.http.post('/v1/skills', {
      title: 'Guitar lessons',
      exchange: 'karma',
      location: PANAJI,
    });
    expect(listing.status, JSON.stringify(listing.body)).toBe(201);
    await reporter.http.post('/v1/reports', {
      targetType: 'skill',
      targetId: listing.body.id,
      reason: 'fake',
    });
    await owner.http.post('/admin/v1/reports/resolve', {
      targetType: 'skill',
      targetId: listing.body.id,
      action: 'remove',
      note: 'Fake listing',
    });
    expect((await t.ctx.repos.skills.findListing(listing.body.id))?.status).toBe('hidden');

    await reporter.http.post('/v1/reports', {
      targetType: 'user',
      targetId: teacher.user.id,
      reason: 'scam',
    });
    const wrong = await owner.http.post('/admin/v1/reports/resolve', {
      targetType: 'user',
      targetId: teacher.user.id,
      action: 'remove',
      note: 'Trying to remove a person',
    });
    expect(wrong.body.details.rule).toBe('use_user_page');
    const marked = await owner.http.post('/admin/v1/reports/resolve', {
      targetType: 'user',
      targetId: teacher.user.id,
      action: 'actioned',
      note: 'Suspended from their page',
    });
    expect(marked.body.resolved).toBe(1);
  });

  it('limits reports to 10 a day so reporting cannot be used to harass', async () => {
    const reporter = await makeCustomer(t, '+919877700020');
    const targets = [];
    for (let i = 0; i < 11; i++) {
      targets.push((await makeCustomer(t, `+9198777001${String(i).padStart(2, '0')}`)).user.id);
    }
    for (const id of targets.slice(0, 10)) {
      const r = await reporter.http.post('/v1/reports', {
        targetType: 'user',
        targetId: id,
        reason: 'fake',
      });
      expect(r.status).toBe(201);
    }
    const eleventh = await reporter.http.post('/v1/reports', {
      targetType: 'user',
      targetId: targets[10],
      reason: 'fake',
    });
    expect(eleventh.body.details.rule).toBe('report_limit');
    t.clock.advance(DAY_MS + 1);
    const tomorrow = await reporter.http.post('/v1/reports', {
      targetType: 'user',
      targetId: targets[10],
      reason: 'fake',
    });
    expect(tomorrow.status).toBe(201);
  });

  it('shows staff this week’s community numbers and newest posts', async () => {
    owner = await (await import('../support/scenario.js')).reloginStaff(t, owner);
    const res = await owner.http.get('/admin/v1/community');
    expect(res.status).toBe(200);
    expect(res.body.windowDays).toBe(7);
    expect(res.body.stats).toHaveProperty('openReports');
    expect(res.body.places.some((p: { name: string }) => p.name === 'Calangute Sea Shack')).toBe(
      true,
    );
    expect(res.body.skills[0]).toHaveProperty('userName');
    expect(JSON.stringify(res.body)).not.toContain('+9198777');
  });

  it('includes reports in a data download and clears their text on account deletion', async () => {
    const reporter = await makeCustomer(t, '+919877700030');
    const target = await makeCustomer(t, '+919877700031');
    await reporter.http.post('/v1/reports', {
      targetType: 'user',
      targetId: target.user.id,
      reason: 'unsafe',
      details: 'Shouted at my mother on 3rd street',
    });
    const exported = await reporter.http.get('/v1/me/export');
    expect(exported.body.reportsSent[0]).toMatchObject({ about: 'user', reason: 'unsafe' });
    expect((await reporter.http.delete('/v1/me')).status).toBeLessThan(300);
    const left = await t.ctx.repos.reports.listByReporter(reporter.user.id);
    expect(left[0]?.details).toBeNull();
  });
});
