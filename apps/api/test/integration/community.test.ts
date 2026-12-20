import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '../../src/shared/domain/clock.js';
import { makeCustomer, makeWorker, PANAJI, runPaidRatedJob } from '../support/scenario.js';
import { createTestApp, signInAs, type TestApp } from '../support/test-app.js';

const MAPUSA = { lat: 15.5937, lng: 73.8142 };
const CALANGUTE = { lat: 15.5439, lng: 73.7553 };

describe('travel sharing', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const offer = (driver: Awaited<ReturnType<typeof makeWorker>>, extra: object = {}) =>
    driver.http.post('/v1/rides', {
      vehicle: 'car',
      from: { ...PANAJI, label: 'Panaji bus stand' },
      to: { ...MAPUSA, label: 'Mapusa market' },
      departAt: new Date(t.clock.now().getTime() + 2 * HOUR_MS).toISOString(),
      seats: 3,
      costShareOnly: true,
      ...extra,
    });

  it('only lets verified drivers offer rides, and computes the fuel cost itself', async () => {
    const unverified = await makeWorker(t, '+919844400001', { verified: false });
    const refused = await offer(unverified);
    expect(refused.status).toBe(422);
    expect(refused.body.details.rule).toBe('verification_required');

    const driver = await makeWorker(t, '+919844400002');
    // A driver cannot inflate the price: mileage and fuel price are clamped to real ranges.
    const ride = await offer(driver, { mileageKmpl: 5, fuelPricePaise: 19_000 });
    expect(ride.status).toBe(201);
    expect(ride.body.fuel.mileageKmpl).toBe(8);
    expect(ride.body.fuel.pricePerLitrePaise).toBe(12_000);
    expect(ride.body.distanceKm).toBeGreaterThan(12);
    expect(ride.body.fuel.sharePaiseIfFull).toBeLessThan(ride.body.fuel.sharePaiseIfOne);
  });

  it('needs the driver to confirm the trip is cost-share only', async () => {
    const driver = await makeWorker(t, '+919844400004');
    expect((await offer(driver, { costShareOnly: undefined })).status).toBe(400);
  });

  it('limits a driver to 4 shared trips a day', async () => {
    const driver = await makeWorker(t, '+919844400003');
    for (let i = 0; i < 4; i++) expect((await offer(driver)).status).toBe(201);
    const fifth = await offer(driver);
    expect(fifth.status).toBe(422);
    expect(fifth.body.details.rule).toBe('ride_limit');
  });

  it('matches riders going the same way, splits fuel for UPI riders and gives Karma for Karma rides', async () => {
    const driver = await makeWorker(t, '+919844400010');
    const ride = (await offer(driver)).body;
    const upiRider = await makeCustomer(t, '+919844400011');
    const karmaRider = await makeCustomer(t, '+919844400012');

    const found = await upiRider.http.get(
      `/v1/rides?fromLat=${PANAJI.lat + 0.005}&fromLng=${PANAJI.lng}&toLat=${MAPUSA.lat}&toLng=${MAPUSA.lng}`,
    );
    expect(found.body.items.map((r: { id: string }) => r.id)).toContain(ride.id);
    const wrongWay = await upiRider.http.get(
      `/v1/rides?fromLat=${PANAJI.lat}&fromLng=${PANAJI.lng}&toLat=${CALANGUTE.lat}&toLng=${CALANGUTE.lng}`,
    );
    expect(wrongWay.body.items.map((r: { id: string }) => r.id)).not.toContain(ride.id);

    const b1 = await upiRider.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' });
    const b2 = await karmaRider.http.post(`/v1/rides/${ride.id}/book`, { settle: 'karma' });
    expect(b1.status).toBe(201);
    expect((await upiRider.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' })).status).toBe(
      409,
    );
    const own = await driver.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' });
    expect(own.body.details.rule).toBe('own_ride');

    for (const b of [b1, b2]) {
      const ok = await driver.http.post(`/v1/rides/${ride.id}/bookings/${b.body.id}/accept`);
      expect(ok.body.status).toBe('accepted');
    }
    const asDriver = await driver.http.get(`/v1/rides/${ride.id}`);
    expect(asDriver.body.viewerRole).toBe('driver');
    expect(asDriver.body.riders).toHaveLength(2);
    expect(asDriver.body.ride.seatsLeft).toBe(1);
    // Numbers are shared only between the driver and confirmed riders.
    expect(asDriver.body.riders[0].rider.phone).toMatch(/^\+91/);
    expect((await upiRider.http.get(`/v1/rides/${ride.id}`)).body.driverPhone).toMatch(/^\+91/);
    const stranger = await makeCustomer(t, '+919844400013');
    expect((await stranger.http.get(`/v1/rides/${ride.id}`)).body.driverPhone).toBeNull();

    expect((await upiRider.http.post(`/v1/rides/${ride.id}/arrived`)).body.details.rule).toBe(
      'too_early',
    );
    t.clock.advance(3 * HOUR_MS);
    const karmaBefore = (await driver.http.get('/v1/me/karma')).body.score;

    const paid = await upiRider.http.post(`/v1/rides/${ride.id}/arrived`);
    expect(paid.status).toBe(200);
    // Fuel split between three people: driver and two riders.
    const expected = Math.ceil(ride.fuel.totalPaise / 3 / 100) * 100;
    expect(paid.body.booking.sharePaise).toBe(expected);
    expect(paid.body.payTo.upiLink).toContain(`am=${(expected / 100).toFixed(2)}`);

    const free = await karmaRider.http.post(`/v1/rides/${ride.id}/arrived`);
    expect(free.body.booking.sharePaise).toBe(0);
    expect(free.body.driverKarma).toBe(3);
    const karmaAfter = (await driver.http.get('/v1/me/karma')).body;
    expect(karmaAfter.score).toBeGreaterThan(karmaBefore);
    expect(karmaAfter.events.some((e: { source: string }) => e.source === 'ride')).toBe(true);
  });

  it('frees a seat when a rider cancels, and the driver can cancel the whole ride', async () => {
    const driver = await makeWorker(t, '+919844400020');
    const ride = (await offer(driver, { seats: 1 })).body;
    const rider = await makeCustomer(t, '+919844400021');
    const other = await makeCustomer(t, '+919844400022');
    const b = (await rider.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' })).body;
    await driver.http.post(`/v1/rides/${ride.id}/bookings/${b.id}/accept`);
    const full = await other.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' });
    expect(full.body.details.rule).toBe('ride_closed');
    await rider.http.post(`/v1/rides/${ride.id}/bookings/${b.id}/cancel`);
    expect((await other.http.post(`/v1/rides/${ride.id}/book`, { settle: 'upi' })).status).toBe(
      201,
    );
    expect((await driver.http.post(`/v1/rides/${ride.id}/cancel`)).status).toBe(204);
    const mine = await other.http.get('/v1/rides/mine');
    expect(mine.body.riding[0].status).toBe('cancelled');
  });
});

describe('skill exchange', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('lists, finds, and completes a Karma session with capped Karma for the helper', async () => {
    const teacher = await makeCustomer(t, '+919855500001');
    const learner = await makeCustomer(t, '+919855500002');

    const scam = await teacher.http.post('/v1/skills', {
      title: 'Spoken English',
      description: 'Pay registration fee first',
      exchange: 'money',
      ratePaise: 20_000,
      location: PANAJI,
    });
    expect(scam.status).toBe(400);
    const listing = await teacher.http.post('/v1/skills', {
      title: 'Spoken English for interviews',
      description: 'Practice speaking for hotel jobs',
      tags: ['English', 'tutor'],
      exchange: 'either',
      ratePaise: 20_000,
      location: PANAJI,
      area: 'Panaji',
    });
    expect(listing.status).toBe(201);
    expect(listing.body.tags).toEqual(['english', 'tutor']);

    const found = await learner.http.get(
      `/v1/skills?lat=${PANAJI.lat}&lng=${PANAJI.lng}&q=english`,
    );
    expect(found.body.items[0].id).toBe(listing.body.id);
    const none = await learner.http.get(`/v1/skills?lat=${PANAJI.lat}&lng=${PANAJI.lng}&q=guitar`);
    expect(none.body.items).toHaveLength(0);

    const session = await learner.http.post(`/v1/skills/${listing.body.id}/request`, {
      exchange: 'karma',
      message: 'Can we practise on Saturday morning?',
    });
    expect(session.status).toBe(201);
    expect(
      (await teacher.http.post(`/v1/skill-sessions/${session.body.id}/complete`, { stars: 5 })).body
        .details.rule,
    ).toBe('learner_confirms');
    const before = await learner.http.get('/v1/skills/mine');
    expect(before.body.sessions[0].otherPerson.phone).toBeNull();
    await teacher.http.post(`/v1/skill-sessions/${session.body.id}/accept`);
    const after = await learner.http.get('/v1/skills/mine');
    expect(after.body.sessions[0].otherPerson.phone).toMatch(/^\+91/);
    const done = await learner.http.post(`/v1/skill-sessions/${session.body.id}/complete`, {
      stars: 5,
    });
    expect(done.body.providerKarma).toBe(5);

    // Same pair again within a week: the session counts, but no more Karma.
    const again = await learner.http.post(`/v1/skills/${listing.body.id}/request`, {
      exchange: 'karma',
      message: 'One more practice please',
    });
    await teacher.http.post(`/v1/skill-sessions/${again.body.id}/accept`);
    const second = await learner.http.post(`/v1/skill-sessions/${again.body.id}/complete`, {
      stars: 5,
    });
    expect(second.body.providerKarma).toBe(0);

    const mine = await teacher.http.get('/v1/skills/mine');
    expect(mine.body.sessions.filter((s: { role: string }) => s.role === 'provider')).toHaveLength(
      2,
    );
  });

  it('respects Karma-only and money-only listings', async () => {
    const helper = await makeCustomer(t, '+919855500010');
    const asker = await makeCustomer(t, '+919855500011');
    const karmaOnly = await helper.http.post('/v1/skills', {
      title: 'Basic smartphone help',
      exchange: 'karma',
      location: PANAJI,
    });
    const wrong = await asker.http.post(`/v1/skills/${karmaOnly.body.id}/request`, {
      exchange: 'money',
      message: 'Please help me set up UPI',
    });
    expect(wrong.body.details.rule).toBe('exchange_mismatch');
  });
});

describe('hotel and business ratings', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('adds a place once, and marks reviews written on the spot as verified visits', async () => {
    const guest = await makeCustomer(t, '+919866600001');
    const worker = await makeWorker(t, '+919866600002');
    const place = { lat: 15.4989, lng: 73.8278 };
    const added = await guest.http.post('/v1/places', {
      name: 'Hotel Mandovi View',
      kind: 'hotel',
      area: 'Panaji',
      location: place,
    });
    expect(added.status).toBe(201);
    const dup = await worker.http.post('/v1/places', {
      name: 'hotel mandovi view',
      kind: 'hotel',
      location: { lat: place.lat + 0.0005, lng: place.lng },
    });
    expect(dup.status).toBe(200);
    expect(dup.body.place.id).toBe(added.body.place.id);
    const id = added.body.place.id;

    const onSite = await guest.http.post(`/v1/places/${id}/reviews`, {
      perspective: 'guest',
      stars: 5,
      tags: ['clean', 'made_up_tag'],
      comment: 'Lovely staff',
      location: place,
    });
    expect(onSite.body.verifiedVisit).toBe(true);
    const asEmployer = await worker.http.post(`/v1/places/${id}/reviews`, {
      perspective: 'worker',
      stars: 2,
      tags: ['late_payment'],
      comment: 'Paid 3 weeks late',
      location: MAPUSA,
    });
    expect(asEmployer.body.verifiedVisit).toBe(false);
    const notWorker = await guest.http.post(`/v1/places/${id}/reviews`, {
      perspective: 'worker',
      stars: 1,
    });
    expect(notWorker.body.details.rule).toBe('workers_only');
    const phone = await guest.http.post(`/v1/places/${id}/reviews`, {
      perspective: 'guest',
      stars: 4,
      comment: 'Call manager 98220 12345',
    });
    expect(phone.status).toBe(400);

    const detail = await guest.http.get(`/v1/places/${id}`);
    expect(detail.body.guests.count).toBe(1);
    expect(detail.body.guests.tags).toEqual([{ tag: 'clean', count: 1 }]);
    expect(detail.body.workers.stars).toBeLessThan(detail.body.guests.stars);
    expect(detail.body.recent.find((r: { mine: boolean }) => r.mine).by).toBe('Customer');

    // Writing again replaces the earlier review and keeps the verified badge.
    await guest.http.post(`/v1/places/${id}/reviews`, { perspective: 'guest', stars: 4 });
    const after = await guest.http.get(`/v1/places/${id}`);
    expect(after.body.guests.count).toBe(1);

    const near = await guest.http.get(`/v1/places?lat=${PANAJI.lat}&lng=${PANAJI.lng}&q=mandovi`);
    expect(near.body.items[0].id).toBe(id);
  });
});

describe('progress: levels, badges, streaks and quests', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('grows with real paid work and never shows point values', async () => {
    const worker = await makeWorker(t, '+919877700001');
    const fresh = await worker.http.get('/v1/me/progress');
    expect(fresh.body.levelName).toBe('Naya');
    expect(fresh.body.badges.find((b: { id: string }) => b.id === 'verified').earned).toBe(true);

    for (let i = 0; i < 3; i++) {
      const customer = await makeCustomer(t, `+91987770010${i}`);
      await runPaidRatedJob(t, customer, worker);
      t.clock.advance(DAY_MS / 4);
    }
    const p = (await worker.http.get('/v1/me/progress')).body;
    expect(p.badges.find((b: { id: string }) => b.id === 'first_job').earned).toBe(true);
    expect(p.quests.find((q: { id: string }) => q.id === 'week_jobs').done).toBe(true);
    expect(p.streakWeeks).toBe(1);
    expect(JSON.stringify(p)).not.toMatch(/"xp"|weight|formula/i);

    const someone = await signInAs(t, '+919877700099');
    expect((await someone.http.get('/v1/me/progress')).body.level).toBe(1);
  });
});

describe('privacy for community data', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('exports rides, skills and reviews, and removes them when the account is deleted', async () => {
    const driver = await makeWorker(t, '+919866600001');
    const ride = await driver.http.post('/v1/rides', {
      vehicle: 'scooter',
      from: { ...PANAJI, label: 'Panaji' },
      to: { ...MAPUSA, label: 'Mapusa' },
      departAt: new Date(t.clock.now().getTime() + HOUR_MS).toISOString(),
      seats: 1,
      costShareOnly: true,
    });
    await driver.http.post('/v1/skills', {
      title: 'Konkani basics',
      exchange: 'karma',
      location: PANAJI,
    });
    const place = await driver.http.post('/v1/places', {
      name: 'Hotel Erase Test',
      kind: 'hotel',
      location: PANAJI,
    });
    await driver.http.post(`/v1/places/${place.body.place.id}/reviews`, {
      perspective: 'guest',
      stars: 4,
      comment: 'Fine stay',
    });

    const exported = (await driver.http.get('/v1/me/export')).body;
    expect(exported.rides.driven).toHaveLength(1);
    expect(exported.skillListings[0].title).toBe('Konkani basics');
    expect(exported.placeReviews[0].stars).toBe(4);

    expect((await driver.http.delete('/v1/me')).status).toBe(204);
    const viewer = await makeCustomer(t, '+919866600002');
    expect((await viewer.http.get(`/v1/rides/${ride.body.id}`)).body.ride.status).toBe('cancelled');
    expect((await viewer.http.get(`/v1/places/${place.body.place.id}`)).body.guests.count).toBe(0);
    const skills = await viewer.http.get(`/v1/skills?lat=${PANAJI.lat}&lng=${PANAJI.lng}`);
    expect(skills.body.items).toHaveLength(0);
  });
});
