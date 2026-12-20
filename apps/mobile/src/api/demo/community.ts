import { haversineKm } from '@/domain/geo';
import {
  clamp,
  fuelCostPaise,
  RIDE_RULES,
  sharePerRiderPaise,
  tripDistanceKm,
} from '@/domain/rides';
import { ApiError, type KreditApi } from '../client';
import type {
  Badge,
  GeoPoint,
  KarmaEvent,
  NewRide,
  NewSkillListing,
  Perspective,
  Place,
  PlaceDetail,
  PlaceKind,
  PlaceReview,
  Progress,
  Quest,
  Ride,
  RideBooking,
  RideDetail,
  RideSettle,
  SkillListing,
  SkillSession,
} from '../types';
import { ME_ID } from './seed';

/** What the community demo needs from the rest of the demo (who "I" am, my Karma). */
export interface DemoHost {
  meName(): string;
  myPhone(): string;
  myUpi(): string | null;
  isVerified(): boolean;
  verificationLevel(): number;
  karmaEvents(): KarmaEvent[];
  addKarma(event: Omit<KarmaEvent, 'id' | 'createdAt'>): void;
  jobsPosted(): number;
  fiveStarRatingsAt(): string[];
}

const rule = (name: string, message: string) =>
  new ApiError(422, 'BUSINESS_RULE_VIOLATION', message, name);
const invalid = (message: string) => new ApiError(400, 'VALIDATION_FAILED', message);
const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what} not found`);
const iso = (d = new Date()) => d.toISOString();
const minutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
let counter = 0;
const id = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++counter).toString(36)}`;
const DAY_MS = 86_400_000;
const DELAY_MS = 2500;

interface DemoRide {
  ride: Omit<Ride, 'driver' | 'seatsLeft' | 'status'> & {
    status: 'open' | 'completed' | 'cancelled';
  };
  driver: { id: string; displayName: string; badges: string[]; phone: string; upi: string | null };
  bookings: (RideBooking & { riderId: string; riderName: string })[];
}

interface DemoListing extends SkillListing {
  lat: number;
  lng: number;
  providerName: string;
  providerPhone: string;
}

interface DemoSession extends Omit<SkillSession, 'role' | 'title' | 'otherPerson'> {
  providerId: string;
  learnerId: string;
  learnerName: string;
  learnerPhone: string;
}

interface DemoReview extends Omit<PlaceReview, 'mine' | 'by'> {
  placeId: string;
  userId: string;
  by: string;
}

const spot = (label: string, lat: number, lng: number) => ({ label, lat, lng });

function newRide(
  driver: DemoRide['driver'],
  from: { label: string; lat: number; lng: number },
  to: { label: string; lat: number; lng: number },
  departInMin: number,
  vehicle: Ride['vehicle'],
  seats: number,
  note: string | null,
): DemoRide {
  const distanceKm = tripDistanceKm(from, to);
  const mileageKmpl = RIDE_RULES.defaultMileageKmpl[vehicle];
  const pricePerLitrePaise = RIDE_RULES.defaultFuelPricePaise;
  const totalPaise = fuelCostPaise(distanceKm, mileageKmpl, pricePerLitrePaise);
  return {
    ride: {
      id: id('ride'),
      driverId: driver.id,
      vehicle,
      from,
      to,
      departAt: minutes(departInMin),
      seats,
      distanceKm,
      fuel: {
        totalPaise,
        mileageKmpl,
        pricePerLitrePaise,
        sharePaiseIfFull: sharePerRiderPaise(totalPaise, seats),
        sharePaiseIfOne: sharePerRiderPaise(totalPaise, 1),
      },
      note,
      status: 'open',
    },
    driver,
    bookings: [],
  };
}

const DRIVERS = {
  anita: {
    id: 'd-anita',
    displayName: 'Anita Fernandes',
    badges: ['phone', 'selfie', 'id_seen'],
    phone: '+919800000201',
    upi: 'anita@okicici',
  },
  savio: {
    id: 'd-savio',
    displayName: 'Savio Dias',
    badges: ['phone', 'selfie'],
    phone: '+919800000202',
    upi: 'savio@oksbi',
  },
  pooja: {
    id: 'd-pooja',
    displayName: 'Pooja Gaonkar',
    badges: ['phone', 'selfie', 'police'],
    phone: '+919800000203',
    upi: 'pooja@ybl',
  },
};

const PLACES_SEED: (Omit<Place, 'distanceKm' | 'guests' | 'workers'> & {
  reviews: [Perspective, number, string[], string | null, string][];
})[] = [
  {
    id: 'p-casa',
    name: 'Casa Candolim Homestay',
    kind: 'homestay',
    area: 'Candolim',
    lat: 15.5186,
    lng: 73.7624,
    reviews: [
      ['guest', 5, ['clean', 'friendly_staff'], 'Lovely family, spotless rooms.', 'Meera'],
      ['worker', 5, ['pays_on_time', 'respectful'], 'Paid the same day, every time.', 'Ramesh'],
      ['worker', 4, ['food_provided'], null, 'Sunita'],
    ],
  },
  {
    id: 'p-baga',
    name: 'Baga Sunset Villas',
    kind: 'villa',
    area: 'Baga',
    lat: 15.5553,
    lng: 73.7517,
    reviews: [
      ['guest', 4, ['good_value'], 'Great pool, a bit noisy on weekends.', 'Rohan'],
      ['worker', 2, ['late_payment'], 'Waited 3 weeks for cleaning money.', 'Fatima'],
    ],
  },
  {
    id: 'p-mandovi',
    name: 'Hotel Mandovi View',
    kind: 'hotel',
    area: 'Panaji',
    lat: 15.4989,
    lng: 73.8225,
    reviews: [
      ['guest', 4, ['clean', 'safe'], null, 'Ajay'],
      ['worker', 5, ['fair_pay', 'safe_for_women'], 'Good place for housekeeping staff.', 'Lata'],
    ],
  },
  {
    id: 'p-ritas',
    name: "Rita's Goan Kitchen",
    kind: 'restaurant',
    area: 'Porvorim',
    lat: 15.5363,
    lng: 73.8256,
    reviews: [['guest', 5, ['good_food', 'good_value'], 'Best fish thali in Porvorim.', 'Neil']],
  },
];

const LISTINGS_SEED: Omit<DemoListing, 'createdAt' | 'status'>[] = [
  {
    id: 's-english',
    userId: 'u-maria',
    providerName: 'Maria Pereira',
    providerPhone: '+919800000301',
    title: 'Spoken English practice for work',
    description: 'Simple English for talking to tourists and villa guests. 45 minutes.',
    tags: ['english', 'language'],
    exchange: 'either',
    ratePaise: 15_000,
    area: 'Panaji',
    remote: true,
    lat: 15.4975,
    lng: 73.8296,
  },
  {
    id: 's-phone',
    userId: 'u-akash',
    providerName: 'Akash Kamat',
    providerPhone: '+919800000302',
    title: 'Smartphone help: UPI, WhatsApp, maps',
    description: 'I help you set up UPI safely and spot scam calls.',
    tags: ['phone', 'upi', 'safety'],
    exchange: 'karma',
    ratePaise: null,
    area: 'Porvorim',
    remote: false,
    lat: 15.5363,
    lng: 73.8256,
  },
  {
    id: 's-tailor',
    userId: 'u-shabana',
    providerName: 'Shabana Shaikh',
    providerPhone: '+919800000303',
    title: 'Tailoring basics: hems and blouse fitting',
    description: null,
    tags: ['tailoring', 'sewing'],
    exchange: 'money',
    ratePaise: 30_000,
    area: 'Mapusa',
    remote: false,
    lat: 15.5937,
    lng: 73.8142,
  },
  {
    id: 's-cook',
    userId: 'u-joao',
    providerName: 'João Rodrigues',
    providerPhone: '+919800000304',
    title: 'Goan home cooking for villa staff',
    description: 'Xacuti, fish curry rice and breakfast for guests.',
    tags: ['cooking', 'villa'],
    exchange: 'either',
    ratePaise: 40_000,
    area: 'Calangute',
    remote: false,
    lat: 15.5439,
    lng: 73.7553,
  },
];

const LEVELS = [
  { level: 1, name: 'Naya', xp: 0 },
  { level: 2, name: 'Sahayak', xp: 50 },
  { level: 3, name: 'Kushal', xp: 150 },
  { level: 4, name: 'Vishwasu', xp: 400 },
  { level: 5, name: 'Ustad', xp: 900 },
  { level: 6, name: 'Goa Star', xp: 2000 },
];
const XP: Record<string, number> = { job: 10, on_time: 2, event: 8, ride: 4, skill: 6 };

/** Monday 00:00 IST of the week containing `at`. */
function weekStart(at: Date): Date {
  const offset = 330 * 60_000;
  const local = new Date(at.getTime() + offset);
  const day = (local.getUTCDay() + 6) % 7;
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight - day * DAY_MS - offset);
}

/**
 * Shared rides, skill exchange, place ratings and progress for demo mode. Like the rest of the
 * demo it follows the server's rules and plays the other person after a short wait.
 */
export class DemoCommunity {
  private rides: DemoRide[] = [];
  private listings: DemoListing[];
  private sessions: DemoSession[] = [];
  private places: (Omit<Place, 'distanceKm' | 'guests' | 'workers'> & { status: 'active' })[];
  private reviews: DemoReview[] = [];

  constructor(private readonly host: DemoHost) {
    const panaji = spot('Panaji (Kadamba bus stand)', 15.4989, 73.8278);
    const mapusa = spot('Mapusa', 15.5937, 73.8142);
    const porvorim = spot('Porvorim', 15.5363, 73.8256);
    const margao = spot('Margao (Madgaon)', 15.2832, 73.9862);
    const calangute = spot('Calangute', 15.5439, 73.7553);
    this.rides.push(
      newRide(DRIVERS.anita, panaji, mapusa, 40, 'car', 3, 'Going to work. AC car, no smoking.'),
      newRide(DRIVERS.savio, porvorim, panaji, 25, 'scooter', 1, 'Helmet provided.'),
      newRide(DRIVERS.pooja, margao, panaji, 90, 'car', 2, null),
      newRide(DRIVERS.anita, mapusa, calangute, 180, 'car', 3, null),
    );
    // A ride you already took this morning, so "I arrived" and paying the share can be tried.
    const past = newRide(DRIVERS.pooja, porvorim, panaji, -35, 'car', 3, 'Morning office run');
    past.bookings.push({
      id: id('booking'),
      rideId: past.ride.id,
      settle: 'upi',
      status: 'accepted',
      sharePaise: null,
      createdAt: minutes(-120),
      riderId: ME_ID,
      riderName: 'You',
    });
    this.rides.push(past);

    const created = iso(new Date(Date.now() - 6 * DAY_MS));
    this.listings = LISTINGS_SEED.map((l) => ({ ...l, status: 'active', createdAt: created }));
    this.places = PLACES_SEED.map(({ reviews: _r, ...p }) => ({ ...p, status: 'active' }));
    for (const p of PLACES_SEED) {
      p.reviews.forEach(([perspective, stars, tags, comment, by], i) => {
        this.reviews.push({
          id: id('review'),
          placeId: p.id,
          userId: `seed-${by}`,
          perspective,
          stars,
          tags,
          comment,
          verifiedVisit: i % 2 === 0,
          by,
          at: iso(new Date(Date.now() - (i + 2) * DAY_MS)),
        });
      });
    }
  }

  private wait<T>(value: T, ms = 250): Promise<T> {
    return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
  }

  /* ---------------------------- Progress ---------------------------- */

  getProgress: KreditApi['getProgress'] = () => {
    const now = new Date();
    const events = this.host.karmaEvents().filter((e) => e.points > 0);
    const xp = events.reduce((sum, e) => sum + (XP[e.source] ?? 0), 0);
    const current = [...LEVELS].reverse().find((l) => xp >= l.xp) ?? LEVELS[0]!;
    const next = LEVELS.find((l) => l.xp > xp) ?? null;
    const count = (list: KarmaEvent[], source: string) =>
      list.filter((e) => e.source === source).length;
    const since = weekStart(now);
    const thisWeek = events.filter((e) => new Date(e.createdAt) >= since);
    const weeks = new Set(
      events
        .filter((e) => e.source !== 'on_time' && e.source in XP)
        .map((e) => weekStart(new Date(e.createdAt)).getTime()),
    );
    let cursor = since.getTime();
    if (!weeks.has(cursor)) cursor -= 7 * DAY_MS;
    let streak = 0;
    while (weeks.has(cursor)) {
      streak++;
      cursor -= 7 * DAY_MS;
    }
    const jobs = count(events, 'job');
    const fiveStars = this.host.fiveStarRatingsAt();
    const badge = (
      bid: string,
      icon: string,
      title: string,
      description: string,
      earned: boolean,
    ): Badge => ({ id: bid, icon, title, description, earned });
    const quest = (
      qid: string,
      icon: string,
      title: string,
      progress: number,
      goal: number,
    ): Quest => ({
      id: qid,
      icon,
      title,
      progress: Math.min(progress, goal),
      goal,
      done: progress >= goal,
    });
    return this.wait<Progress>({
      level: current.level,
      levelName: current.name,
      nextLevelName: next?.name ?? null,
      toNextLevel: next ? Math.round(((xp - current.xp) / (next.xp - current.xp)) * 100) / 100 : 1,
      streakWeeks: streak,
      badges: [
        badge('first_job', '🎉', 'First paid job', 'Finish your first paid job', jobs >= 1),
        badge('ten_jobs', '🔟', 'Ten jobs', 'Finish 10 paid jobs', jobs >= 10),
        badge('fifty_jobs', '🏅', 'Fifty jobs', 'Finish 50 paid jobs', jobs >= 50),
        badge(
          'five_star',
          '⭐',
          'Five-star five',
          'Get five 5-star ratings',
          fiveStars.length >= 5,
        ),
        badge(
          'on_time',
          '⏰',
          'Always on time',
          'Arrive on time for 5 jobs',
          count(events, 'on_time') >= 5,
        ),
        badge(
          'community',
          '🌱',
          'Community hero',
          'Attend 3 community events',
          count(events, 'event') >= 3,
        ),
        badge('rides', '🚗', 'Road buddy', 'Share 5 rides', count(events, 'ride') >= 5),
        badge('mentor', '🎓', 'Mentor', 'Help 3 people learn a skill', count(events, 'skill') >= 3),
        badge(
          'verified',
          '🪪',
          'Verified',
          'Complete any verification check',
          this.host.verificationLevel() >= 1,
        ),
        badge('streak', '🔥', 'On fire', 'Stay active 4 weeks in a row', streak >= 4),
        badge(
          'host',
          '🏡',
          'Local hirer',
          'Post 3 jobs for local workers',
          this.host.jobsPosted() >= 3,
        ),
      ],
      quests: [
        quest('week_jobs', '🧰', 'Finish 2 paid jobs this week', count(thisWeek, 'job'), 2),
        quest(
          'week_five_star',
          '⭐',
          'Earn a 5-star rating this week',
          fiveStars.filter((at) => new Date(at) >= since).length,
          1,
        ),
        quest('week_event', '🌱', 'Join a community event this week', count(thisWeek, 'event'), 1),
        quest(
          'week_help',
          '🤝',
          'Share a ride or teach a skill this week',
          count(thisWeek, 'ride') + count(thisWeek, 'skill'),
          1,
        ),
      ],
      questsResetAt: iso(new Date(since.getTime() + 7 * DAY_MS)),
    });
  };

  /* ---------------------------- Rides ---------------------------- */

  private present(r: DemoRide): Ride {
    const taken = r.bookings.filter((b) => b.status === 'accepted' || b.status === 'completed');
    const full = taken.length >= r.ride.seats;
    return {
      ...r.ride,
      seatsLeft: Math.max(0, r.ride.seats - taken.length),
      status: full && r.ride.status === 'open' ? 'full' : r.ride.status,
      driver: { id: r.driver.id, displayName: r.driver.displayName, badges: r.driver.badges },
    };
  }

  private findRide(rideId: string) {
    const r = this.rides.find((x) => x.ride.id === rideId);
    if (!r) throw notFound('Ride');
    return r;
  }

  private me() {
    return {
      id: ME_ID,
      displayName: this.host.meName(),
      badges: this.host.isVerified() ? ['phone', 'selfie'] : ['phone'],
      phone: this.host.myPhone(),
      upi: this.host.myUpi(),
    };
  }

  offerRide: KreditApi['offerRide'] = async (input: NewRide) => {
    if (!this.host.isVerified()) {
      throw rule(
        'verification_required',
        'Get verified (a selfie is enough) before offering rides',
      );
    }
    const depart = new Date(input.departAt);
    if (depart.getTime() < Date.now() - 5 * 60_000)
      throw invalid('Departure must be in the future');
    if (depart.getTime() > Date.now() + 7 * DAY_MS) {
      throw invalid('Rides can be offered up to 7 days ahead');
    }
    const max = RIDE_RULES.maxSeats[input.vehicle];
    if (input.seats < 1 || input.seats > max) {
      throw invalid(`A ${input.vehicle} can take 1 to ${max} people`);
    }
    const distanceKm = tripDistanceKm(input.from, input.to);
    if (distanceKm < 1) throw invalid('Start and end are the same place');
    if (distanceKm > RIDE_RULES.maxDistanceKm) {
      throw invalid(`Rides can be up to ${RIDE_RULES.maxDistanceKm} km`);
    }
    const day = depart.toDateString();
    const today = this.rides.filter(
      (r) =>
        r.driver.id === ME_ID &&
        r.ride.status !== 'cancelled' &&
        new Date(r.ride.departAt).toDateString() === day,
    );
    if (today.length >= RIDE_RULES.maxTripsPerDay) {
      throw rule(
        'ride_limit',
        `You can share up to ${RIDE_RULES.maxTripsPerDay} trips a day. KREDIT rides are for sharing a trip you are already making.`,
      );
    }
    const mileageKmpl = clamp(
      input.mileageKmpl ?? RIDE_RULES.defaultMileageKmpl[input.vehicle],
      RIDE_RULES.mileageRange[input.vehicle],
    );
    const pricePerLitrePaise = clamp(
      input.fuelPricePaise ?? RIDE_RULES.defaultFuelPricePaise,
      RIDE_RULES.fuelPriceRange,
    );
    const totalPaise = fuelCostPaise(distanceKm, mileageKmpl, pricePerLitrePaise);
    const r: DemoRide = {
      ride: {
        id: id('ride'),
        driverId: ME_ID,
        vehicle: input.vehicle,
        from: input.from,
        to: input.to,
        departAt: depart.toISOString(),
        seats: input.seats,
        distanceKm,
        fuel: {
          totalPaise,
          mileageKmpl,
          pricePerLitrePaise,
          sharePaiseIfFull: sharePerRiderPaise(totalPaise, input.seats),
          sharePaiseIfOne: sharePerRiderPaise(totalPaise, 1),
        },
        note: input.note?.trim() || null,
        status: 'open',
      },
      driver: this.me(),
      bookings: [],
    };
    this.rides.push(r);
    // Someone going the same way asks for a seat shortly after.
    setTimeout(() => {
      if (r.ride.status !== 'open') return;
      r.bookings.push({
        id: id('booking'),
        rideId: r.ride.id,
        settle: 'karma',
        status: 'requested',
        sharePaise: null,
        createdAt: iso(),
        riderId: 'u-student',
        riderName: 'Kavya (student)',
      });
    }, DELAY_MS);
    return this.wait(this.present(r));
  };

  searchRides: KreditApi['searchRides'] = async ({ from, to }) => {
    const found = this.rides
      .filter(
        (r) =>
          r.driver.id !== ME_ID &&
          r.ride.status === 'open' &&
          new Date(r.ride.departAt).getTime() > Date.now() - 15 * 60_000 &&
          haversineKm(from, r.ride.from) <= 2.5 &&
          haversineKm(to, r.ride.to) <= 2.5,
      )
      .map((r) => this.present(r))
      .filter((r) => r.seatsLeft > 0)
      .sort((a, b) => a.departAt.localeCompare(b.departAt));
    return this.wait(found, 350);
  };

  /** Rides leaving soon anywhere in Goa, for the screen before someone picks a route. */
  upcomingRides() {
    return this.rides
      .filter((r) => r.driver.id !== ME_ID && r.ride.status === 'open')
      .filter((r) => new Date(r.ride.departAt).getTime() > Date.now())
      .map((r) => this.present(r))
      .sort((a, b) => a.departAt.localeCompare(b.departAt));
  }

  listMyRides: KreditApi['listMyRides'] = async () =>
    this.wait({
      driving: this.rides.filter((r) => r.driver.id === ME_ID).map((r) => this.present(r)),
      riding: this.rides
        .filter((r) => r.bookings.some((b) => b.riderId === ME_ID && b.status !== 'cancelled'))
        .map((r) => this.present(r)),
    });

  getRide: KreditApi['getRide'] = async (rideId) => this.wait(this.detail(this.findRide(rideId)));

  private detail(r: DemoRide): RideDetail {
    const isDriver = r.driver.id === ME_ID;
    const mine = r.bookings.find((b) => b.riderId === ME_ID) ?? null;
    const strip = ({ riderId: _id, riderName: _n, ...b }: DemoRide['bookings'][number]) => b;
    const confirmed = (b: RideBooking) => b.status === 'accepted' || b.status === 'completed';
    let payTo: RideDetail['payTo'] = null;
    if (
      mine &&
      mine.settle === 'upi' &&
      mine.status === 'completed' &&
      mine.sharePaise &&
      r.driver.upi
    ) {
      payTo = {
        upiVpa: r.driver.upi,
        name: r.driver.displayName,
        upiLink: `upi://pay?pa=${encodeURIComponent(r.driver.upi)}&pn=${encodeURIComponent(r.driver.displayName)}&am=${(mine.sharePaise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent('KREDIT ride fuel share')}`,
      };
    }
    return {
      ride: this.present(r),
      driverPhone: mine && confirmed(mine) ? r.driver.phone : null,
      viewerRole: isDriver ? 'driver' : mine ? 'rider' : 'viewer',
      myBooking: mine ? strip(mine) : null,
      riders: isDriver
        ? r.bookings
            .filter((b) => b.status !== 'cancelled')
            .map((b) => ({
              ...strip(b),
              rider: {
                id: b.riderId,
                displayName: b.riderName,
                phone: confirmed(b) ? '+919800000401' : null,
              },
            }))
        : null,
      payTo,
    };
  }

  requestSeat: KreditApi['requestSeat'] = async (rideId, settle: RideSettle) => {
    const r = this.findRide(rideId);
    if (r.driver.id === ME_ID) throw rule('own_ride', 'This is your own ride');
    const ride = this.present(r);
    if (ride.status !== 'open') throw rule('ride_closed', 'This ride has no free seats');
    if (new Date(ride.departAt).getTime() < Date.now() - 15 * 60_000) {
      throw rule('ride_closed', 'This ride has already left');
    }
    const existing = r.bookings.find((b) => b.riderId === ME_ID);
    if (existing && (existing.status === 'requested' || existing.status === 'accepted')) {
      throw new ApiError(409, 'CONFLICT', 'You already asked for a seat');
    }
    const booking = existing ?? {
      id: id('booking'),
      rideId,
      settle,
      status: 'requested' as const,
      sharePaise: null,
      createdAt: iso(),
      riderId: ME_ID,
      riderName: this.host.meName(),
    };
    booking.status = 'requested';
    booking.settle = settle;
    if (!existing) r.bookings.push(booking);
    // The driver accepts after a moment.
    setTimeout(() => {
      if (booking.status === 'requested' && this.present(r).seatsLeft > 0) {
        booking.status = 'accepted';
      }
    }, DELAY_MS);
    const { riderId: _id, riderName: _n, ...out } = booking;
    return this.wait(out);
  };

  respondToSeat: KreditApi['respondToSeat'] = async (rideId, bookingId, accept) => {
    const r = this.findRide(rideId);
    if (r.driver.id !== ME_ID) throw notFound('Ride');
    const b = r.bookings.find((x) => x.id === bookingId);
    if (!b) throw notFound('Booking');
    if (b.status !== 'requested') throw rule('booking_state', 'Already answered');
    if (accept && this.present(r).seatsLeft === 0) throw rule('ride_full', 'No seats left');
    b.status = accept ? 'accepted' : 'declined';
    const { riderId: _id, riderName: _n, ...out } = b;
    return this.wait(out);
  };

  cancelSeat: KreditApi['cancelSeat'] = async (rideId, bookingId) => {
    const r = this.findRide(rideId);
    const b = r.bookings.find((x) => x.id === bookingId);
    if (!b || (b.riderId !== ME_ID && r.driver.id !== ME_ID)) throw notFound('Booking');
    if (b.status !== 'requested' && b.status !== 'accepted') {
      throw rule('booking_state', 'This seat is not active');
    }
    b.status = 'cancelled';
    const { riderId: _id, riderName: _n, ...out } = b;
    return this.wait(out);
  };

  cancelRide: KreditApi['cancelRide'] = async (rideId) => {
    const r = this.findRide(rideId);
    if (r.driver.id !== ME_ID) throw new ApiError(403, 'FORBIDDEN', 'Only the driver can cancel');
    if (r.ride.status !== 'open') throw rule('ride_closed', 'This ride is already closed');
    for (const b of r.bookings) {
      if (b.status === 'requested' || b.status === 'accepted') b.status = 'cancelled';
    }
    r.ride.status = 'cancelled';
    await this.wait(null);
  };

  confirmArrival: KreditApi['confirmArrival'] = async (rideId) => {
    const r = this.findRide(rideId);
    if (Date.now() < new Date(r.ride.departAt).getTime()) {
      throw rule('too_early', 'Confirm after the ride');
    }
    const b = r.bookings.find((x) => x.riderId === ME_ID);
    if (!b || b.status !== 'accepted') {
      throw rule('booking_state', 'You do not have a confirmed seat on this ride');
    }
    const riders = r.bookings.filter(
      (x) => x.status === 'accepted' || x.status === 'completed',
    ).length;
    b.status = 'completed';
    b.sharePaise = b.settle === 'upi' ? sharePerRiderPaise(r.ride.fuel.totalPaise, riders) : 0;
    if (r.ride.status === 'open') r.ride.status = 'completed';
    return this.wait({ ...this.detail(r), driverKarma: b.settle === 'karma' ? 3 : 0 });
  };

  /* ---------------------------- Skills ---------------------------- */

  private presentListing(l: DemoListing, near?: GeoPoint): SkillListing {
    const { lat: _lat, lng: _lng, providerName, providerPhone: _p, ...rest } = l;
    return {
      ...rest,
      ...(near ? { distanceKm: Math.round(haversineKm(near, l) * 10) / 10 } : {}),
      provider: {
        id: l.userId,
        displayName: providerName,
        badges: l.userId === ME_ID ? [] : ['phone', 'selfie'],
      },
    };
  }

  createSkill: KreditApi['createSkill'] = async (input: NewSkillListing) => {
    if (
      /\b(fee|deposit|advance|registration)\b/i.test(`${input.title} ${input.description ?? ''}`)
    ) {
      throw rule('fee_language', 'Listings cannot ask for fees or advance payments');
    }
    const mine = this.listings.filter((l) => l.userId === ME_ID && l.status !== 'hidden');
    if (mine.length >= 5) throw rule('listing_limit', 'You can list up to 5 skills');
    const listing: DemoListing = {
      id: id('skill'),
      userId: ME_ID,
      providerName: this.host.meName(),
      providerPhone: this.host.myPhone(),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      tags: input.tags ?? [],
      exchange: input.exchange,
      ratePaise: input.exchange === 'karma' ? null : (input.ratePaise ?? null),
      area: input.area ?? null,
      remote: input.remote ?? false,
      status: 'active',
      createdAt: iso(),
      lat: input.location.lat,
      lng: input.location.lng,
    };
    this.listings.push(listing);
    // Someone nearby asks to learn soon after.
    setTimeout(() => {
      this.sessions.push({
        id: id('session'),
        listingId: listing.id,
        exchange: listing.exchange === 'money' ? 'money' : 'karma',
        message: 'Hi! Could you teach me this on Sunday afternoon?',
        status: 'requested',
        stars: null,
        completedAt: null,
        createdAt: iso(),
        providerId: ME_ID,
        learnerId: 'u-learner',
        learnerName: 'Dinesh Velip',
        learnerPhone: '+919800000402',
      });
    }, DELAY_MS);
    return this.wait(this.presentListing(listing));
  };

  setSkillStatus: KreditApi['setSkillStatus'] = async (listingId, status) => {
    const l = this.listings.find((x) => x.id === listingId && x.userId === ME_ID);
    if (!l) throw notFound('Listing');
    l.status = status;
    return this.wait(this.presentListing(l));
  };

  searchSkills: KreditApi['searchSkills'] = async ({ near, q, exchange }) => {
    const words = q?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    const found = this.listings
      .filter((l) => l.userId !== ME_ID && l.status === 'active')
      .filter((l) => l.remote || haversineKm(near, l) <= 15)
      .filter((l) =>
        words.every((w) =>
          `${l.title} ${l.description ?? ''} ${l.tags.join(' ')}`.toLowerCase().includes(w),
        ),
      )
      .filter((l) => !exchange || l.exchange === exchange || l.exchange === 'either')
      .sort((a, b) => haversineKm(near, a) - haversineKm(near, b))
      .map((l) => this.presentListing(l, near));
    return this.wait(found, 300);
  };

  listMySkills: KreditApi['listMySkills'] = async () => {
    const sessions = this.sessions
      .filter((s) => s.providerId === ME_ID || s.learnerId === ME_ID)
      .map((s): SkillSession => {
        const listing = this.listings.find((l) => l.id === s.listingId)!;
        const iTeach = s.providerId === ME_ID;
        const { providerId: _p, learnerId: _l, learnerName, learnerPhone, ...rest } = s;
        return {
          ...rest,
          role: iTeach ? 'provider' : 'learner',
          title: listing.title,
          otherPerson: iTeach
            ? {
                id: s.learnerId,
                displayName: learnerName,
                phone: s.status === 'accepted' ? learnerPhone : null,
              }
            : {
                id: listing.userId,
                displayName: listing.providerName,
                phone: s.status === 'accepted' ? listing.providerPhone : null,
              },
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return this.wait({
      listings: this.listings
        .filter((l) => l.userId === ME_ID && l.status !== 'hidden')
        .map((l) => this.presentListing(l)),
      sessions,
    });
  };

  requestSkill: KreditApi['requestSkill'] = async (listingId, exchange, message) => {
    const l = this.listings.find((x) => x.id === listingId && x.status === 'active');
    if (!l) throw notFound('Listing');
    if (l.userId === ME_ID) throw rule('own_listing', 'This is your own listing');
    if (l.exchange !== 'either' && l.exchange !== exchange) {
      throw rule('exchange_mismatch', `This person offers it for ${l.exchange} only`);
    }
    const open = this.sessions.filter(
      (s) => s.learnerId === ME_ID && (s.status === 'requested' || s.status === 'accepted'),
    );
    if (open.length >= 5) throw rule('too_many_requests', 'Finish or cancel some requests first');
    const session: DemoSession = {
      id: id('session'),
      listingId,
      exchange,
      message: message.trim(),
      status: 'requested',
      stars: null,
      completedAt: null,
      createdAt: iso(),
      providerId: l.userId,
      learnerId: ME_ID,
      learnerName: this.host.meName(),
      learnerPhone: this.host.myPhone(),
    };
    this.sessions.push(session);
    setTimeout(() => {
      if (session.status === 'requested') session.status = 'accepted';
    }, DELAY_MS);
    const mine = (await this.listMySkills()).sessions.find((s) => s.id === session.id)!;
    return mine;
  };

  private session(sessionId: string) {
    const s = this.sessions.find((x) => x.id === sessionId);
    if (!s || (s.providerId !== ME_ID && s.learnerId !== ME_ID)) throw notFound('Session');
    return s;
  }

  respondToSkill: KreditApi['respondToSkill'] = async (sessionId, accept) => {
    const s = this.session(sessionId);
    if (s.providerId !== ME_ID) throw notFound('Session');
    if (s.status !== 'requested') throw rule('session_state', 'Already answered');
    s.status = accept ? 'accepted' : 'declined';
    if (accept) {
      // The demo learner confirms the session a little later and rates it.
      setTimeout(() => {
        if (s.status !== 'accepted') return;
        s.status = 'completed';
        s.stars = 5;
        s.completedAt = iso();
        if (s.exchange === 'karma') {
          const listing = this.listings.find((l) => l.id === s.listingId);
          this.host.addKarma({
            source: 'skill',
            sourceId: s.id,
            points: 5,
            reason: `Helped someone learn: ${listing?.title ?? 'a skill'}`,
          });
        }
      }, DELAY_MS * 2);
    }
    await this.wait(null);
  };

  cancelSkill: KreditApi['cancelSkill'] = async (sessionId) => {
    const s = this.session(sessionId);
    if (s.status !== 'requested' && s.status !== 'accepted') {
      throw rule('session_state', 'This session is closed');
    }
    s.status = 'cancelled';
    await this.wait(null);
  };

  completeSkill: KreditApi['completeSkill'] = async (sessionId, stars) => {
    const s = this.session(sessionId);
    if (s.learnerId !== ME_ID) throw rule('learner_confirms', 'The learner confirms the session');
    if (s.status !== 'accepted') {
      throw rule('session_state', 'Only an accepted session can be completed');
    }
    s.status = 'completed';
    s.stars = stars;
    s.completedAt = iso();
    await this.wait(null);
  };

  /* ---------------------------- Places ---------------------------- */

  private score(reviews: DemoReview[]) {
    if (!reviews.length) return { stars: null, count: 0, tags: [] as string[] };
    let sum = 0;
    let weight = 0;
    for (const r of reviews) {
      const w = r.verifiedVisit ? 1 : 0.5;
      sum += r.stars * w;
      weight += w;
    }
    const stars = Math.round(((3.5 * 3 + sum) / (3 + weight)) * 10) / 10;
    const counts = new Map<string, number>();
    for (const r of reviews) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    const tags = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([t]) => t);
    return { stars, count: reviews.length, tags };
  }

  private summary(p: (typeof this.places)[number], from?: GeoPoint): Place {
    const reviews = this.reviews.filter((r) => r.placeId === p.id);
    const { status: _s, ...place } = p;
    return {
      ...place,
      distanceKm: from ? Math.round(haversineKm(from, p) * 10) / 10 : null,
      guests: this.score(reviews.filter((r) => r.perspective === 'guest')),
      workers: this.score(reviews.filter((r) => r.perspective === 'worker')),
    };
  }

  searchPlaces: KreditApi['searchPlaces'] = async ({ near, q, kind }) => {
    const words = q?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    const found = this.places
      .filter((p) => haversineKm(near, p) <= 15)
      .filter((p) => !kind || p.kind === kind)
      .filter((p) => words.every((w) => `${p.name} ${p.area ?? ''}`.toLowerCase().includes(w)))
      .sort((a, b) => haversineKm(near, a) - haversineKm(near, b))
      .map((p) => this.summary(p, near));
    return this.wait(found, 300);
  };

  addPlace: KreditApi['addPlace'] = async (input) => {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const existing = this.places.find(
      (p) => norm(p.name) === norm(input.name) && haversineKm(p, input.location) <= 0.15,
    );
    if (existing) return this.wait({ place: this.summary(existing), existed: true });
    const place = {
      id: id('place'),
      name: input.name.trim(),
      kind: input.kind as PlaceKind,
      area: input.area ?? null,
      lat: input.location.lat,
      lng: input.location.lng,
      status: 'active' as const,
    };
    this.places.push(place);
    return this.wait({ place: this.summary(place), existed: false });
  };

  getPlace: KreditApi['getPlace'] = async (placeId) => {
    const p = this.places.find((x) => x.id === placeId);
    if (!p) throw notFound('Place');
    const detail: PlaceDetail = {
      ...this.summary(p),
      tagOptions: {
        guest: [
          'clean',
          'friendly_staff',
          'good_value',
          'safe',
          'good_food',
          'noisy',
          'overpriced',
          'dirty',
        ],
        worker: [
          'pays_on_time',
          'fair_pay',
          'respectful',
          'safe_for_women',
          'food_provided',
          'late_payment',
          'rude',
          'unsafe',
        ],
      },
      recent: this.reviews
        .filter((r) => r.placeId === placeId && (r.comment || r.tags.length))
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(({ placeId: _p, userId, ...r }) => ({ ...r, mine: userId === ME_ID })),
    };
    return this.wait(detail);
  };

  reviewPlace: KreditApi['reviewPlace'] = async (placeId, input) => {
    const p = this.places.find((x) => x.id === placeId);
    if (!p) throw notFound('Place');
    if (/(\+?91[\s-]?)?[6-9]\d{9}/.test(input.comment ?? '')) {
      throw invalid('Please do not include phone numbers in reviews');
    }
    const verifiedVisit = !!input.location && haversineKm(input.location, p) <= 0.3;
    const existing = this.reviews.find(
      (r) => r.placeId === placeId && r.userId === ME_ID && r.perspective === input.perspective,
    );
    const review: DemoReview = existing ?? {
      id: id('review'),
      placeId,
      userId: ME_ID,
      perspective: input.perspective,
      stars: input.stars,
      tags: [],
      comment: null,
      verifiedVisit,
      by: this.host.meName().split(' ')[0] ?? 'You',
      at: iso(),
    };
    review.stars = input.stars;
    review.tags = input.tags;
    review.comment = input.comment?.trim() || null;
    review.verifiedVisit = review.verifiedVisit || verifiedVisit;
    review.at = iso();
    if (!existing) this.reviews.push(review);
    return this.wait({ id: review.id, verifiedVisit: review.verifiedVisit, stars: review.stars });
  };

  /* ---------------------------- Reports ---------------------------- */

  private reported = new Set<string>();

  reportContent: KreditApi['reportContent'] = async (input) => {
    if (input.targetType === 'place_review') {
      const own = this.reviews.find((r) => r.id === input.targetId)?.userId === ME_ID;
      if (own) throw rule('own_content', 'You cannot report your own post');
    }
    const key = `${input.targetType}:${input.targetId}`;
    const duplicate = this.reported.has(key);
    this.reported.add(key);
    return this.wait({
      received: true,
      duplicate,
      message: 'Thank you. Our Goa team will look at this, usually within a day.',
    });
  };
}
