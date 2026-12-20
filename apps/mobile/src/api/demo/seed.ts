import type {
  CommunityEvent,
  Dispute,
  Flag,
  KarmaEvent,
  Rating,
  ScoreBreakdown,
  Task,
} from '../types';

/**
 * Sample data for demo mode: a small slice of North Goa. Every name and number is made up.
 */

export const PANAJI = { lat: 15.4909, lng: 73.8278 };

export const ME_ID = 'me';

export interface DemoWorker {
  id: string;
  displayName: string;
  area: string;
  headline: string;
  skills: string[];
  lat: number;
  lng: number;
  karma: number;
  lifetimePaidJobs: number;
  paidJobsLast7d: number;
  averageStars: number;
  ratingsCount: number;
  hiredByContact: boolean;
  breakdown: Omit<ScoreBreakdown, 'nearness'>;
  memberSince: string;
  onWatch?: boolean;
}

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

export const WORKERS: DemoWorker[] = [
  {
    id: 'w-ramesh',
    displayName: 'Ramesh Naik',
    area: 'Panaji',
    headline: 'Plumber, 12 years. Villas and apartments.',
    skills: ['plumber', 'water-tank-cleaning'],
    lat: 15.4952,
    lng: 73.8261,
    karma: 642,
    lifetimePaidJobs: 214,
    paidJobsLast7d: 9,
    averageStars: 4.8,
    ratingsCount: 188,
    hiredByContact: true,
    breakdown: { karma: 0.642, quality: 0.94, reliability: 0.93, mutual: 1, paidThisWeek: 0.9 },
    memberSince: daysAgo(400),
  },
  {
    id: 'w-salim',
    displayName: 'Salim Shaikh',
    area: 'Porvorim',
    headline: 'Electrician and AC service.',
    skills: ['electrician', 'ac-repair', 'appliance-repair'],
    lat: 15.5216,
    lng: 73.8312,
    karma: 418,
    lifetimePaidJobs: 97,
    paidJobsLast7d: 5,
    averageStars: 4.6,
    ratingsCount: 81,
    hiredByContact: false,
    breakdown: { karma: 0.418, quality: 0.9, reliability: 0.88, mutual: 0, paidThisWeek: 0.5 },
    memberSince: daysAgo(260),
  },
  {
    id: 'w-maria',
    displayName: 'Maria Fernandes',
    area: 'Candolim',
    headline: 'Villa housekeeping and deep cleaning.',
    skills: ['villa-housekeeping', 'house-cleaning', 'deep-cleaning', 'laundry-ironing'],
    lat: 15.5181,
    lng: 73.7624,
    karma: 571,
    lifetimePaidJobs: 160,
    paidJobsLast7d: 7,
    averageStars: 4.9,
    ratingsCount: 142,
    hiredByContact: true,
    breakdown: { karma: 0.571, quality: 0.96, reliability: 0.95, mutual: 1, paidThisWeek: 0.7 },
    memberSince: daysAgo(330),
  },
  {
    id: 'w-anita',
    displayName: 'Anita Gaonkar',
    area: 'Panaji',
    headline: 'Home cook: Goan, North Indian, Konkani thali.',
    skills: ['cook', 'house-cleaning'],
    lat: 15.4881,
    lng: 73.8305,
    karma: 236,
    lifetimePaidJobs: 41,
    paidJobsLast7d: 4,
    averageStars: 4.7,
    ratingsCount: 35,
    hiredByContact: false,
    breakdown: { karma: 0.236, quality: 0.89, reliability: 0.84, mutual: 0, paidThisWeek: 0.4 },
    memberSince: daysAgo(120),
  },
  {
    id: 'w-deepak',
    displayName: 'Deepak Kumar',
    area: 'Calangute',
    headline: 'New to KREDIT. Plumbing and fittings.',
    skills: ['plumber', 'helper-labour'],
    lat: 15.5439,
    lng: 73.7553,
    karma: 18,
    lifetimePaidJobs: 2,
    paidJobsLast7d: 1,
    averageStars: 5,
    ratingsCount: 2,
    hiredByContact: false,
    breakdown: { karma: 0.018, quality: 0.79, reliability: 0.62, mutual: 0, paidThisWeek: 0.1 },
    memberSince: daysAgo(9),
  },
  {
    id: 'w-joseph',
    displayName: 'Joseph D’Souza',
    area: 'Mapusa',
    headline: 'Carpenter and painter.',
    skills: ['carpenter', 'painter', 'plumber'],
    lat: 15.5937,
    lng: 73.8142,
    karma: 309,
    lifetimePaidJobs: 66,
    paidJobsLast7d: 2,
    averageStars: 4.4,
    ratingsCount: 58,
    hiredByContact: false,
    breakdown: { karma: 0.309, quality: 0.82, reliability: 0.8, mutual: 0, paidThisWeek: 0.2 },
    memberSince: daysAgo(210),
    onWatch: true,
  },
  {
    id: 'w-sunita',
    displayName: 'Sunita Parab',
    area: 'Porvorim',
    headline: 'Gardening, coconut plucking, pool cleaning.',
    skills: ['gardening', 'pool-cleaning', 'coconut-plucking'],
    lat: 15.5302,
    lng: 73.8201,
    karma: 352,
    lifetimePaidJobs: 74,
    paidJobsLast7d: 3,
    averageStars: 4.7,
    ratingsCount: 60,
    hiredByContact: true,
    breakdown: { karma: 0.352, quality: 0.91, reliability: 0.9, mutual: 1, paidThisWeek: 0.3 },
    memberSince: daysAgo(190),
  },
];

export const CUSTOMERS = [
  { id: 'c-villa', displayName: 'Casa Azul Villas', rating: 4.7, ratingsCount: 23 },
  { id: 'c-priya', displayName: 'Priya Kamat', rating: 4.9, ratingsCount: 8 },
  { id: 'c-hotel', displayName: 'Sea Breeze Homestay', rating: 4.3, ratingsCount: 15 },
];

const baseTask = {
  description: null,
  addressText: null,
  photoUrls: [],
  assignedAt: null,
  startedAt: null,
  startDistanceM: null,
  completedAt: null,
  closedAt: null,
  cancelledAt: null,
};

/** Tasks you posted as a customer. */
export const MY_TASKS: Task[] = [
  {
    ...baseTask,
    id: 't-ac',
    customerId: ME_ID,
    categorySlug: 'ac-repair',
    title: 'AC not cooling in bedroom',
    description: 'Split AC, 1.5 ton. Makes noise and does not cool.',
    lat: PANAJI.lat + 0.002,
    lng: PANAJI.lng - 0.001,
    addressText: 'Altinho, Panaji',
    budgetPaise: 120_000,
    scheduledFor: daysAgo(6),
    status: 'closed',
    assignedWorkerId: 'w-salim',
    assignedAt: daysAgo(6.1),
    startedAt: daysAgo(6),
    completedAt: daysAgo(5.95),
    closedAt: daysAgo(5.9),
    createdAt: daysAgo(6.2),
  },
];

/** Offers waiting for you as a worker. */
export const INCOMING_OFFERS = [
  {
    customer: CUSTOMERS[0]!,
    task: {
      ...baseTask,
      id: 't-villa-clean',
      customerId: 'c-villa',
      categorySlug: 'plumber',
      title: 'Bathroom tap leaking, villa 3',
      description: 'Guests arrive at 4 pm. Tap in the master bathroom drips constantly.',
      lat: 15.5175,
      lng: 73.7641,
      addressText: 'Casa Azul, Candolim',
      budgetPaise: 60_000,
      scheduledFor: hoursFromNow(2),
      status: 'offered' as const,
      assignedWorkerId: null,
      createdAt: daysAgo(0.01),
    },
  },
  {
    customer: CUSTOMERS[1]!,
    task: {
      ...baseTask,
      id: 't-priya-kitchen',
      customerId: 'c-priya',
      categorySlug: 'plumber',
      title: 'Kitchen sink blocked',
      description: null,
      lat: 15.4931,
      lng: 73.8222,
      addressText: 'Miramar, Panaji',
      budgetPaise: 45_000,
      scheduledFor: hoursFromNow(5),
      status: 'offered' as const,
      assignedWorkerId: null,
      createdAt: daysAgo(0.02),
    },
  },
];

/** Your Karma history as a worker (you start as a Rising plumber). */
export const MY_KARMA_EVENTS: KarmaEvent[] = [
  {
    id: 'k1',
    source: 'job',
    sourceId: 'past-1',
    points: 50,
    weights: { base: 50, value: 1, rater: 1, repeat: 1, stars: 5 },
    reason: '5-star paid job',
    createdAt: daysAgo(2),
  },
  {
    id: 'k2',
    source: 'on_time',
    sourceId: 'past-1',
    points: 5,
    weights: {},
    reason: 'Arrived on time',
    createdAt: daysAgo(2),
  },
  {
    id: 'k3',
    source: 'job',
    sourceId: 'past-2',
    points: 24,
    weights: { base: 40, value: 0.6, rater: 1, repeat: 1, stars: 4 },
    reason: '4-star paid job',
    createdAt: daysAgo(5),
  },
  {
    id: 'k4',
    source: 'event',
    sourceId: 'e-past',
    points: 10,
    weights: {},
    reason: 'Miramar beach clean-up',
    createdAt: daysAgo(8),
  },
  {
    id: 'k5',
    source: 'job',
    sourceId: 'past-3',
    points: 60,
    weights: { base: 50, value: 1.2, rater: 1, repeat: 1, stars: 5 },
    reason: '5-star paid job',
    createdAt: daysAgo(11),
  },
  {
    id: 'k6',
    source: 'job',
    sourceId: 'past-4',
    points: 25,
    weights: { base: 50, value: 1, rater: 1, repeat: 0.5, stars: 5 },
    reason: '5-star paid job (repeat customer, half points)',
    createdAt: daysAgo(15),
  },
  {
    id: 'k7',
    source: 'job',
    sourceId: 'past-5',
    points: 40,
    weights: { base: 40, value: 1, rater: 1, repeat: 1, stars: 4 },
    reason: '4-star paid job',
    createdAt: daysAgo(21),
  },
];

export const RECENT_RATINGS: Rating[] = [
  {
    id: 'r1',
    taskId: 'past-1',
    raterId: 'c-priya',
    rateeId: ME_ID,
    direction: 'customer_to_worker',
    stars: 5,
    tags: ['on_time', 'clean_work'],
    comment: 'Fixed it in 30 minutes. Very polite.',
    createdAt: daysAgo(2),
  },
  {
    id: 'r2',
    taskId: 'past-2',
    raterId: 'c-hotel',
    rateeId: ME_ID,
    direction: 'customer_to_worker',
    stars: 4,
    tags: ['good_value'],
    comment: null,
    createdAt: daysAgo(5),
  },
];

export const EVENTS: CommunityEvent[] = [
  {
    id: 'e-beach',
    leaderId: 'leader-1',
    title: 'Miramar beach clean-up',
    description: 'Gloves and bags provided. Meet at the lifeguard tower.',
    lat: 15.4826,
    lng: 73.8077,
    addressText: 'Miramar beach, Panaji',
    startsAt: hoursFromNow(20),
    endsAt: hoursFromNow(23),
    capacity: 40,
    karmaPerPerson: 10,
    status: 'scheduled',
  },
  {
    id: 'e-blood',
    leaderId: 'leader-2',
    title: 'Blood donation drive',
    description: 'With GMC Bambolim. Bring a photo ID.',
    lat: 15.5005,
    lng: 73.8312,
    addressText: 'Community hall, Panaji',
    startsAt: hoursFromNow(70),
    endsAt: hoursFromNow(75),
    capacity: 60,
    karmaPerPerson: 20,
    status: 'scheduled',
  },
  {
    id: 'e-river',
    leaderId: ME_ID,
    title: 'Mandovi riverfront plastic pick-up',
    description: 'You are the leader of this one. Show the QR code to check people in.',
    lat: 15.4989,
    lng: 73.8278,
    addressText: 'Dayanand Bandodkar Marg, Panaji',
    startsAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    endsAt: hoursFromNow(2),
    capacity: 25,
    karmaPerPerson: 8,
    status: 'scheduled',
  },
];

export const FLAGS: Flag[] = [
  {
    id: 'f1',
    userId: 'w-joseph',
    rule: 'start_far_from_task',
    severity: 'medium',
    sourceId: 'task-x1',
    details: { distanceM: 2840 },
    status: 'open',
    createdAt: daysAgo(1),
  },
  {
    id: 'f2',
    userId: 'u-ring-1',
    rule: 'collusion_ring',
    severity: 'high',
    sourceId: null,
    details: { members: 4, internalJobs: 11, insularity: 0.92 },
    status: 'open',
    createdAt: daysAgo(0.5),
  },
  {
    id: 'f3',
    userId: 'u-fast',
    rule: 'job_too_fast',
    severity: 'medium',
    sourceId: 'task-x2',
    details: { minutes: 2, amountPaise: 150_000 },
    status: 'open',
    createdAt: daysAgo(0.2),
  },
  {
    id: 'f4',
    userId: 'u-gps',
    rule: 'impossible_travel',
    severity: 'high',
    sourceId: null,
    details: { km: 11.2, minutes: 2, kmh: 336 },
    status: 'open',
    createdAt: daysAgo(0.1),
  },
];

export const DISPUTES: Dispute[] = [
  {
    id: 'd1',
    taskId: 'task-x3',
    raisedBy: 'w-anita',
    kind: 'payment_not_received',
    description: 'Customer says paid but no money came to my UPI.',
    status: 'open',
    outcome: null,
    createdAt: daysAgo(0.7),
  },
];
