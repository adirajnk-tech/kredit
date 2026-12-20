import { haversineKm } from '@/domain/geo';
import { bandFor, jobPoints, scoreFrom } from '@/domain/karma';
import { matchScore, topReasons } from '@/domain/matching';
import { ApiError, type KreditApi } from '../client';
import type {
  Attendance,
  Category,
  CommunityEvent,
  Consent,
  EventDetail,
  KarmaEvent,
  Me,
  Message,
  Offer,
  Payment,
  Rating,
  SupportTicket,
  SupportTicketDetail,
  Task,
  TaskStatus,
  TicketKind,
  VerificationCheck,
  WorkerOffer,
  WorkerProfile,
} from '../types';
import categories from './categories.json';
import { DemoCommunity } from './community';
import { assessMessage } from './scam';
import {
  EVENTS,
  INCOMING_OFFERS,
  ME_ID,
  MY_KARMA_EVENTS,
  MY_TASKS,
  PANAJI,
  RECENT_RATINGS,
  WORKERS,
} from './seed';

const rule = (name: string, message: string) =>
  new ApiError(422, 'BUSINESS_RULE_VIOLATION', message, name);
const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what} not found`);
const iso = (d = new Date()) => d.toISOString();
let counter = 0;
const id = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++counter).toString(36)}`;

/** Simulated other side: how long the demo waits before the "other person" acts. */
const DEMO_DELAY_MS = 2500;

interface DemoJobState {
  task: Task;
  offers: Offer[];
  payment: Payment | null;
  messages: Message[];
  ratings: Rating[];
  /** Codes the customer reads to the worker. */
  startCode: string;
  finishCode: string;
  /** When the simulated other side should take its next step. */
  nextStepAt: number | null;
}

const fourDigits = () => String(1000 + Math.floor(Math.random() * 9000));

/**
 * A complete, in-browser KREDIT for demos and design reviews. It follows the same rules as the
 * server for states, codes, payments, ratings and Karma, and plays the other person (customer
 * or worker) automatically after a short delay so one person can walk through every flow.
 */
export class DemoApi implements KreditApi {
  readonly mode = 'demo' as const;
  private signedIn = false;
  private me: Me = {
    id: ME_ID,
    phone: '+919800000000',
    email: null,
    displayName: null,
    photoUrl: null,
    language: 'en',
    area: 'Panaji',
    home: PANAJI,
    roles: ['customer', 'worker', 'leader'],
    status: 'active',
    createdAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
  };
  private worker: WorkerProfile = {
    headline: 'Plumber and helper, 6 years',
    bio: null,
    skills: ['plumber', 'helper-labour'],
    radiusKm: 10,
    isAvailable: true,
    location: PANAJI,
    upiVpa: 'you@okaxis',
    yearsExperience: 6,
    updatedAt: iso(),
  };
  private consents: Consent[] = [];
  private jobs = new Map<string, DemoJobState>();
  private workerOffers: WorkerOffer[] = [];
  private karmaEvents: KarmaEvent[] = [...MY_KARMA_EVENTS];
  private events: CommunityEvent[] = EVENTS.map((e) => ({ ...e }));
  private attendance = new Map<string, Attendance[]>();
  private frozen = new Set<string>();
  private checks: VerificationCheck[] = [];
  private tickets: SupportTicketDetail[] = [];
  private emergency: { name: string; phone: string } | null = null;
  private community = new DemoCommunity({
    meName: () => this.me.displayName ?? 'You',
    myPhone: () => this.me.phone ?? '+919800000000',
    myUpi: () => this.worker.upiVpa,
    isVerified: () => this.verifiedLevel() >= 1,
    verificationLevel: () => this.verifiedLevel(),
    karmaEvents: () => this.karmaEvents,
    addKarma: (e) => this.karmaEvents.unshift({ ...e, id: id('k'), createdAt: iso() }),
    jobsPosted: () => [...this.jobs.values()].filter((j) => j.task.customerId === ME_ID).length,
    fiveStarRatingsAt: () =>
      this.karmaEvents
        .filter((e) => e.source === 'job' && e.reason.startsWith('5-star'))
        .map((e) => e.createdAt),
  });

  private verifiedLevel() {
    const live = (k: VerificationCheck['kind']) =>
      this.checks.some((c) => c.kind === k && c.status === 'approved');
    return live('police') ? 3 : live('selfie') ? 1 : 0;
  }

  constructor() {
    for (const t of MY_TASKS) {
      this.jobs.set(t.id, {
        task: { ...t },
        offers: [],
        payment: null,
        messages: [],
        ratings: [],
        startCode: fourDigits(),
        finishCode: fourDigits(),
        nextStepAt: null,
      });
    }
    for (const o of INCOMING_OFFERS) {
      const offer: Offer = {
        id: id('offer'),
        taskId: o.task.id,
        workerId: ME_ID,
        status: 'pending',
        sentAt: iso(),
        expiresAt: iso(new Date(Date.now() + 15 * 60_000)),
        respondedAt: null,
      };
      this.jobs.set(o.task.id, {
        task: { ...o.task },
        offers: [offer],
        payment: null,
        messages: [],
        ratings: [],
        startCode: fourDigits(),
        finishCode: fourDigits(),
        nextStepAt: null,
      });
      this.workerOffers.push({
        offer,
        customer: o.customer,
        task: {
          id: o.task.id,
          categorySlug: o.task.categorySlug,
          title: o.task.title,
          description: o.task.description,
          budgetPaise: o.task.budgetPaise,
          scheduledFor: o.task.scheduledFor,
          approxLocation: {
            lat: Math.round(o.task.lat * 100) / 100,
            lng: Math.round(o.task.lng * 100) / 100,
          },
        },
      });
    }
    // Some people have already joined events.
    this.attendance.set('e-river', [
      ...['Aarti', 'Vikram', 'Neha'].map((n, i) => ({
        eventId: 'e-river',
        userId: `v-${n}`,
        joinedAt: iso(),
        checkedInAt: i < 2 ? iso() : null,
        checkInDistanceM: i < 2 ? 40 + i * 25 : null,
        checkedOutAt: null,
      })),
    ]);
  }

  private delay<T>(value: T, ms = 250): Promise<T> {
    return new Promise((resolve) => setTimeout(() => resolve(value), ms));
  }

  private job(taskId: string): DemoJobState {
    const job = this.jobs.get(taskId);
    if (!job) throw notFound('Task');
    this.advance(job);
    return job;
  }

  private setStatus(job: DemoJobState, status: TaskStatus) {
    job.task = { ...job.task, status };
  }

  /** Plays the other person: accepts offers, enters codes, pays, confirms, rates. */
  private advance(job: DemoJobState) {
    if (job.nextStepAt === null || Date.now() < job.nextStepAt) return;
    job.nextStepAt = null;
    const t = job.task;
    const iAmCustomer = t.customerId === ME_ID;
    if (iAmCustomer) {
      if (t.status === 'offered') {
        const first = job.offers.find((o) => o.status === 'pending');
        if (!first) return;
        for (const o of job.offers) {
          o.status = o === first ? 'accepted' : 'superseded';
          o.respondedAt = iso();
        }
        job.task = {
          ...t,
          status: 'assigned',
          assignedWorkerId: first.workerId,
          assignedAt: iso(),
        };
        this.say(job, first.workerId, 'Namaste! I have accepted. I will reach on time.');
      } else if (t.status === 'assigned') {
        job.task = { ...t, status: 'in_progress', startedAt: iso(), startDistanceM: 35 };
        job.nextStepAt = Date.now() + DEMO_DELAY_MS * 2;
      } else if (t.status === 'in_progress') {
        job.task = { ...t, status: 'completed', completedAt: iso() };
      } else if (t.status === 'completed' && job.payment?.status === 'reported') {
        job.payment = { ...job.payment, status: 'confirmed', confirmedAt: iso() };
        this.setStatus(job, 'paid');
        job.nextStepAt = Date.now() + DEMO_DELAY_MS;
      } else if (t.status === 'paid' && !job.ratings.some((r) => r.raterId !== ME_ID)) {
        this.addRating(job, t.assignedWorkerId!, ME_ID, 5, ['polite', 'paid_on_time']);
      }
    } else {
      // I am the worker; the customer is simulated.
      if (t.status === 'completed' && !job.payment) {
        job.payment = {
          id: id('pay'),
          taskId: t.id,
          payerId: t.customerId,
          payeeId: ME_ID,
          amountPaise: t.budgetPaise,
          method: 'upi_direct',
          upiReference: String(400000000000 + Math.floor(Math.random() * 99999999999)),
          payerVpa: null,
          status: 'reported',
          reportedAt: iso(),
          confirmedAt: null,
        };
        this.say(job, t.customerId, 'Paid on UPI. Please check and confirm.');
      } else if (t.status === 'paid' && !job.ratings.some((r) => r.raterId === t.customerId)) {
        this.addRating(job, t.customerId, ME_ID, 5, ['on_time', 'clean_work']);
        const prev = [...this.jobs.values()].filter(
          (j) =>
            j !== job &&
            j.task.customerId === t.customerId &&
            j.task.assignedWorkerId === ME_ID &&
            ['paid', 'closed'].includes(j.task.status),
        ).length;
        const p = jobPoints({
          stars: 5,
          amountPaise: t.budgetPaise,
          raterWeight: 1,
          previousPairJobs: prev,
        });
        this.karmaEvents.unshift({
          id: id('k'),
          source: 'job',
          sourceId: t.id,
          points: p.points,
          reason: '5-star paid job',
          createdAt: iso(),
        });
        this.maybeClose(job);
      }
    }
  }

  private say(job: DemoJobState, senderId: string, body: string) {
    job.messages.push({ id: id('m'), taskId: job.task.id, senderId, body, createdAt: iso() });
  }

  private addRating(
    job: DemoJobState,
    raterId: string,
    rateeId: string,
    stars: number,
    tags: string[],
  ) {
    job.ratings.push({
      id: id('r'),
      taskId: job.task.id,
      raterId,
      rateeId,
      direction: rateeId === job.task.customerId ? 'worker_to_customer' : 'customer_to_worker',
      stars,
      tags,
      comment: null,
      createdAt: iso(),
    });
    this.maybeClose(job);
  }

  private maybeClose(job: DemoJobState) {
    if (job.ratings.length >= 2 && job.task.status === 'paid') {
      job.task = { ...job.task, status: 'closed', closedAt: iso() };
    }
  }

  // Identity
  async signIn() {
    this.signedIn = true;
    return this.delay({
      accessToken: 'demo',
      accessTokenExpiresIn: 900,
      refreshToken: 'demo',
      refreshTokenExpiresAt: iso(),
      user: this.me,
      isNewUser: this.me.displayName === null,
    });
  }
  startHandoff: KreditApi['startHandoff'] = () => this.delay({ code: 'demo-handoff-code' });
  redeemHandoff: KreditApi['redeemHandoff'] = () => this.signIn();
  async signOut() {
    this.signedIn = false;
  }

  // Me
  async getMe() {
    if (!this.signedIn) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in first');
    return this.delay({ user: this.me, worker: this.worker, consents: this.consents }, 120);
  }
  async updateMe(patch: Parameters<KreditApi['updateMe']>[0]) {
    const { confirmAdult, ...rest } = patch;
    if (confirmAdult && rest.birthYear && new Date().getFullYear() - rest.birthYear < 18) {
      throw rule('under_18', 'KREDIT is for people aged 18 and over');
    }
    this.me = { ...this.me, ...rest, ...(confirmAdult ? { adultConfirmed: true } : {}) };
    return this.delay(this.me);
  }
  async upsertWorkerProfile(input: Partial<WorkerProfile>) {
    if (input.upiVpa && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(input.upiVpa)) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'Enter a valid UPI ID, like name@bank');
    }
    this.worker = { ...this.worker, ...input, updatedAt: iso() };
    return this.delay(this.worker);
  }
  async setAvailability(isAvailable: boolean) {
    this.worker = { ...this.worker, isAvailable };
    return this.delay(this.worker);
  }
  async recordConsent(purpose: Consent['purpose'], granted: boolean, version: string) {
    this.consents = [
      ...this.consents.filter((c) => c.purpose !== purpose),
      { purpose, granted, version },
    ];
  }
  async syncContacts(phones: string[]) {
    return this.delay({ stored: phones.length });
  }
  async deleteAccount() {
    this.signedIn = false;
  }
  async exportMyData() {
    return this.delay({
      exportedAt: iso(),
      format: 'kredit-export-v1',
      note: 'Demo data only',
      account: this.me,
      workerProfile: this.worker,
      consents: this.consents,
      karmaHistory: this.karmaEvents,
      tasks: [...this.jobs.values()].map((j) => j.task),
      supportRequests: this.tickets.map(({ messages: _m, ...t }) => t),
      verificationChecks: this.checks,
    });
  }
  async setEmergencyContact(contact: { name: string; phone: string } | null) {
    if (contact) {
      const digits = contact.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!/^[6-9]\d{9}$/.test(digits)) {
        throw new ApiError(400, 'VALIDATION_FAILED', 'Enter a valid Indian mobile number');
      }
      this.emergency = { name: contact.name.trim(), phone: `+91${digits}` };
    } else this.emergency = null;
    this.me = {
      ...this.me,
      emergencyContactName: this.emergency?.name ?? null,
      hasEmergencyContact: !!this.emergency,
    };
    return this.delay(this.emergency ?? { name: null, phone: null });
  }

  // Safety
  async sos(location: { lat: number; lng: number }, _taskId?: string) {
    const map = `https://maps.google.com/?q=${location.lat.toFixed(5)},${location.lng.toFixed(5)}`;
    const ticket = await this.openTicket('safety', 'SOS alert', `SOS pressed. Location: ${map}`);
    return this.delay({
      reference: ticket.reference,
      emergencyNumbers: [
        { label: 'Police, fire, ambulance', number: '112' },
        { label: 'Ambulance', number: '108' },
        { label: 'Women helpline', number: '1091' },
      ],
      emergencyContact: this.emergency,
      shareMessage: `I need help. This is my location: ${map} (sent from KREDIT SOS)`,
    });
  }

  // Verification
  async getVerification() {
    const live = (k: VerificationCheck['kind']) =>
      this.checks.some((c) => c.kind === k && c.status === 'approved');
    const badges: ('phone' | 'selfie' | 'police')[] = ['phone'];
    if (live('selfie')) badges.push('selfie');
    if (live('police')) badges.push('police');
    const verified = badges.length > 1;
    return this.delay({
      level: live('police') ? 3 : live('selfie') ? 1 : 0,
      badges,
      checks: this.checks,
      vouches: { received: 1, needed: 3 },
      jobsLeftBeforeCheck: verified ? null : 2,
    });
  }
  async uploadPhoto(_purpose: string, uri: string) {
    return this.delay(uri, 400);
  }
  private submitCheck(kind: 'selfie' | 'police', reference: string | null) {
    if (this.checks.some((c) => c.kind === kind && c.status === 'pending')) {
      throw new ApiError(409, 'CONFLICT', 'This is already waiting for review');
    }
    const check: VerificationCheck = {
      id: id('check'),
      kind,
      status: 'pending',
      reference,
      note: null,
      submittedAt: iso(),
      reviewedAt: null,
      expiresAt: null,
    };
    this.checks.push(check);
    // The demo "team" approves after a short wait so the whole flow can be seen.
    setTimeout(() => {
      check.status = 'approved';
      check.reviewedAt = iso();
    }, DEMO_DELAY_MS * 2);
    return this.delay(check);
  }
  async submitSelfie(_photoUrl: string) {
    return this.submitCheck('selfie', null);
  }
  async submitPoliceCertificate(_photoUrl: string, reference?: string) {
    return this.submitCheck('police', reference?.trim() || null);
  }
  async vouchFor(_workerId: string) {
    throw rule('cannot_vouch_yet', 'You can vouch once you have 100 Karma and 3 paid jobs');
  }

  // Support
  async listTickets() {
    return this.delay(this.tickets.map(({ messages: _m, ...t }) => t as SupportTicket));
  }
  async getTicket(ticketId: string) {
    const t = this.tickets.find((x) => x.id === ticketId);
    if (!t) throw notFound('Request');
    return this.delay(t);
  }
  async openTicket(kind: TicketKind, subject: string, body: string) {
    const now = Date.now();
    const days =
      kind === 'safety' ? 1 : kind === 'help' ? 3 : kind === 'consent_withdrawal' ? 7 : 30;
    const ticket: SupportTicketDetail = {
      id: id('ticket'),
      reference: `KR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      kind,
      subject,
      status: 'open',
      dueAt: iso(new Date(now + days * 86_400_000)),
      createdAt: iso(),
      resolvedAt: null,
      messages: [{ id: id('tm'), fromKredit: false, body, createdAt: iso() }],
    };
    this.tickets.unshift(ticket);
    setTimeout(() => {
      ticket.messages.push({
        id: id('tm'),
        fromKredit: true,
        body: 'Thanks, we got this. A KREDIT team member in Goa will reply here soon. (demo)',
        createdAt: iso(),
      });
    }, DEMO_DELAY_MS);
    const { messages: _m, ...summary } = ticket;
    return this.delay(summary as SupportTicket);
  }
  async replyToTicket(ticketId: string, body: string) {
    const t = this.tickets.find((x) => x.id === ticketId);
    if (!t) throw notFound('Request');
    t.messages.push({ id: id('tm'), fromKredit: false, body, createdAt: iso() });
    await this.delay(null, 100);
  }

  async listCategories() {
    return this.delay(categories as Category[], 100);
  }

  // Tasks
  async postTask(input: Parameters<KreditApi['postTask']>[0]) {
    const task: Task = {
      id: id('task'),
      customerId: ME_ID,
      categorySlug: input.categorySlug,
      title: input.title,
      description: input.description ?? null,
      lat: input.location.lat,
      lng: input.location.lng,
      addressText: input.addressText ?? null,
      budgetPaise: input.budgetPaise,
      photoUrls: [],
      scheduledFor: input.scheduledFor,
      status: 'open',
      assignedWorkerId: null,
      assignedAt: null,
      startedAt: null,
      startDistanceM: null,
      completedAt: null,
      closedAt: null,
      cancelledAt: null,
      createdAt: iso(),
    };
    this.jobs.set(task.id, {
      task,
      offers: [],
      payment: null,
      messages: [],
      ratings: [],
      startCode: fourDigits(),
      finishCode: fourDigits(),
      nextStepAt: null,
    });
    return this.delay(task, 400);
  }

  async listTasks(as: 'customer' | 'worker') {
    const items = [...this.jobs.values()]
      .map((j) => {
        this.advance(j);
        return j.task;
      })
      .filter((t) => (as === 'customer' ? t.customerId === ME_ID : t.assignedWorkerId === ME_ID))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return this.delay(items, 150);
  }

  async getTask(taskId: string) {
    const job = this.job(taskId);
    const viewerRole: 'customer' | 'worker' = job.task.customerId === ME_ID ? 'customer' : 'worker';
    return this.delay(
      {
        task: job.task,
        viewerRole,
        offers:
          viewerRole === 'customer' ? job.offers : job.offers.filter((o) => o.workerId === ME_ID),
        payment: job.payment,
      },
      120,
    );
  }

  async suggestWorkers(taskId: string) {
    const { task } = this.job(taskId);
    const ranked = WORKERS.filter(
      (w) => w.skills.includes(task.categorySlug) && !this.frozen.has(w.id),
    )
      .map((w) => {
        const distanceKm = Math.round(haversineKm(task, w) * 10) / 10;
        const breakdown = { ...w.breakdown, nearness: Math.max(0, 1 - distanceKm / 10) };
        return {
          workerId: w.id,
          displayName: w.displayName,
          photoUrl: null,
          karmaScore: w.karma,
          paidJobsLast7d: w.paidJobsLast7d,
          lifetimePaidJobs: w.lifetimePaidJobs,
          hiredByContact: w.hiredByContact,
          isNewWorker: w.lifetimePaidJobs < 5,
          distanceKm,
          badges: w.lifetimePaidJobs >= 3 ? ['selfie'] : [],
          reasons: topReasons(breakdown),
          rank: 0,
          score: matchScore(breakdown, w.onWatch),
        };
      })
      .filter((w) => w.distanceKm <= 15)
      .sort((a, b) => b.score - a.score);
    // Reserve one top-5 slot for a newcomer, like the server does.
    const newcomer = ranked.findIndex((w) => w.isNewWorker);
    if (newcomer >= 5) ranked.splice(4, 0, ranked.splice(newcomer, 1)[0]!);
    const top = ranked.slice(0, 10).map(({ score: _score, ...w }, i) => ({ ...w, rank: i + 1 }));
    return this.delay(top, 350);
  }

  async sendOffers(taskId: string, workerIds: string[]) {
    const job = this.job(taskId);
    if (!['open', 'offered'].includes(job.task.status)) {
      throw rule('task_state', 'This task is no longer open');
    }
    if (workerIds.length < 1 || workerIds.length > 3) {
      throw rule('offer_limit', 'Choose 1 to 3 workers');
    }
    const offers = workerIds.map<Offer>((workerId) => ({
      id: id('offer'),
      taskId,
      workerId,
      status: 'pending',
      sentAt: iso(),
      expiresAt: iso(new Date(Date.now() + 15 * 60_000)),
      respondedAt: null,
    }));
    job.offers.push(...offers);
    this.setStatus(job, 'offered');
    job.nextStepAt = Date.now() + DEMO_DELAY_MS;
    return this.delay(offers);
  }

  async cancelTask(taskId: string) {
    const job = this.job(taskId);
    if (!['open', 'offered', 'assigned'].includes(job.task.status)) {
      throw rule('task_state', 'Work has started, so the task cannot be cancelled');
    }
    job.task = { ...job.task, status: 'cancelled', cancelledAt: iso() };
    job.nextStepAt = null;
    return this.delay(job.task);
  }

  async getCodes(taskId: string) {
    const job = this.job(taskId);
    const s = job.task.status;
    // Viewing the code is the customer's cue that the worker has arrived; the demo worker enters it.
    if (s === 'assigned' && job.nextStepAt === null)
      job.nextStepAt = Date.now() + DEMO_DELAY_MS * 2;
    return this.delay({
      startCode: s === 'assigned' ? job.startCode : null,
      finishCode: s === 'in_progress' ? job.finishCode : null,
    });
  }

  /** Demo helper: the code a simulated customer would read out to you. */
  demoCodeFor(taskId: string): string | null {
    const job = this.jobs.get(taskId);
    if (!job) return null;
    if (job.task.status === 'assigned') return job.startCode;
    if (job.task.status === 'in_progress') return job.finishCode;
    return null;
  }

  async startTask(taskId: string, code: string) {
    const job = this.job(taskId);
    if (job.task.status !== 'assigned') throw rule('task_state', 'This job cannot be started now');
    if (code !== job.startCode) throw rule('wrong_code', 'That code is not right');
    job.task = { ...job.task, status: 'in_progress', startedAt: iso(), startDistanceM: 40 };
    this.karmaEvents.unshift({
      id: id('k'),
      source: 'on_time',
      sourceId: taskId,
      points: 5,
      reason: 'Arrived on time',
      createdAt: iso(),
    });
    return this.delay(job.task);
  }

  async completeTask(taskId: string, code: string) {
    const job = this.job(taskId);
    if (job.task.status !== 'in_progress') throw rule('task_state', 'Start the job first');
    if (code !== job.finishCode) throw rule('wrong_code', 'That code is not right');
    job.task = { ...job.task, status: 'completed', completedAt: iso() };
    job.nextStepAt = Date.now() + DEMO_DELAY_MS;
    return this.delay(job.task);
  }

  async reportNoShow(taskId: string) {
    const job = this.job(taskId);
    if (job.task.status !== 'assigned') throw rule('task_state', 'Only before work starts');
    job.task = { ...job.task, status: 'open', assignedWorkerId: null, assignedAt: null };
    job.nextStepAt = null;
    return this.delay(job.task);
  }

  async listMessages(taskId: string) {
    return this.delay([...this.job(taskId).messages], 80);
  }
  async sendMessage(taskId: string, body: string) {
    const job = this.job(taskId);
    const msg: Message = {
      id: id('m'),
      taskId,
      senderId: ME_ID,
      body,
      warning: assessMessage(body, { jobCodeContext: true }).warning,
      createdAt: iso(),
    };
    job.messages.push(msg);
    const other = job.task.customerId === ME_ID ? job.task.assignedWorkerId : job.task.customerId;
    if (other) setTimeout(() => this.say(job, other, 'Okay, noted 👍'), 1500);
    return this.delay(msg, 100);
  }

  // Offers
  async listOffers() {
    const now = Date.now();
    return this.delay(
      this.workerOffers.filter(
        (o) => o.offer.status === 'pending' && new Date(o.offer.expiresAt).getTime() > now,
      ),
    );
  }
  async respondToOffer(offerId: string, accept: boolean) {
    const wo = this.workerOffers.find((o) => o.offer.id === offerId);
    if (wo?.offer.status !== 'pending') throw rule('offer_closed', 'This offer is no longer open');
    wo.offer.status = accept ? 'accepted' : 'declined';
    wo.offer.respondedAt = iso();
    if (accept) {
      const job = this.job(wo.task.id);
      job.task = { ...job.task, status: 'assigned', assignedWorkerId: ME_ID, assignedAt: iso() };
      this.say(job, job.task.customerId, 'Thank you! Please call at the gate, I will open.');
    }
    await this.delay(undefined);
  }

  // Payments
  async getPaymentInstructions(taskId: string) {
    const job = this.job(taskId);
    const worker = WORKERS.find((w) => w.id === job.task.assignedWorkerId);
    const vpa = `${(worker?.displayName ?? 'worker').split(' ')[0]!.toLowerCase()}@okhdfc`;
    return this.delay({
      payeeVpa: vpa,
      payeeName: worker?.displayName ?? null,
      suggestedAmountPaise: job.task.budgetPaise,
      upiLink: `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(worker?.displayName ?? '')}&am=${(job.task.budgetPaise / 100).toFixed(2)}&cu=INR&tn=KREDIT`,
    });
  }
  async reportPayment(taskId: string, amountPaise: number, upiReference: string) {
    const job = this.job(taskId);
    if (job.task.status !== 'completed')
      throw rule('payment_state', 'Pay after the job is finished');
    if (!/^\d{12}$/.test(upiReference)) {
      throw new ApiError(400, 'VALIDATION_FAILED', 'The UPI reference (UTR) has 12 digits');
    }
    const used = [...this.jobs.values()].some((j) => j.payment?.upiReference === upiReference);
    if (used) throw new ApiError(409, 'CONFLICT', 'This UPI reference was already used');
    job.payment = {
      id: id('pay'),
      taskId,
      payerId: ME_ID,
      payeeId: job.task.assignedWorkerId!,
      amountPaise,
      method: 'upi_direct',
      upiReference,
      payerVpa: null,
      status: 'reported',
      reportedAt: iso(),
      confirmedAt: null,
    };
    job.nextStepAt = Date.now() + DEMO_DELAY_MS;
    return this.delay(job.payment);
  }
  async confirmPayment(taskId: string, received: boolean) {
    const job = this.job(taskId);
    if (job.payment?.status !== 'reported') throw rule('payment_state', 'No payment to confirm');
    if (received) {
      job.payment = { ...job.payment, status: 'confirmed', confirmedAt: iso() };
      this.setStatus(job, 'paid');
      job.nextStepAt = Date.now() + DEMO_DELAY_MS;
    } else {
      job.payment = { ...job.payment, status: 'disputed' };
      this.setStatus(job, 'disputed');
    }
    await this.delay(undefined);
  }

  // Ratings
  async rate(taskId: string, stars: number, tags: string[], comment?: string) {
    const job = this.job(taskId);
    if (job.task.status !== 'paid')
      throw rule('task_state', 'You can rate after payment is confirmed');
    if (job.ratings.some((r) => r.raterId === ME_ID))
      throw new ApiError(409, 'CONFLICT', 'You already rated');
    const ratee = job.task.customerId === ME_ID ? job.task.assignedWorkerId! : job.task.customerId;
    this.addRating(job, ME_ID, ratee, stars, tags);
    const mine = job.ratings.at(-1)!;
    if (comment) mine.comment = comment;
    return this.delay(mine);
  }
  async listRatings(taskId: string) {
    const job = this.job(taskId);
    const bothRated = job.ratings.length >= 2;
    return this.delay(
      job.ratings
        .filter((r) => r.raterId === ME_ID || r.rateeId === ME_ID)
        .map((r) => ({ ...r, hidden: r.raterId !== ME_ID && !bothRated })),
    );
  }
  async raiseDispute(taskId: string) {
    const job = this.job(taskId);
    this.setStatus(job, 'disputed');
    await this.delay(undefined);
  }

  // Karma
  async getKarma() {
    const now = new Date();
    const score = scoreFrom(this.karmaEvents, now);
    return this.delay({
      userId: ME_ID,
      score,
      band: bandFor(score),
      frozen: false,
      windowDays: 30,
      maxScore: 1000,
      computedAt: iso(now),
      events: this.karmaEvents,
    });
  }
  async getPassport() {
    const paid = [...this.jobs.values()].filter(
      (j) => j.task.assignedWorkerId === ME_ID && ['paid', 'closed'].includes(j.task.status),
    );
    return this.delay({
      userId: ME_ID,
      memberSince: this.me.createdAt,
      lifetimePaidJobs: 37 + paid.length,
      lifetimeEarnedPaise: 2_214_000 + paid.reduce((s, j) => s + j.task.budgetPaise, 0),
      paidJobsLast7d: 3 + paid.length,
      firstJobAt: this.me.createdAt,
      categories: [
        { slug: 'plumber', jobs: 29 + paid.length },
        { slug: 'helper-labour', jobs: 8 },
      ],
      averageStars: 4.7,
      ratingsCount: 33 + paid.length,
      disputesLost: 0,
    });
  }
  async getPublicWorker(userId: string) {
    if (userId === ME_ID) {
      const k = await this.getKarma();
      const p = await this.getPassport();
      return {
        userId,
        displayName: this.me.displayName ?? 'You',
        photoUrl: null,
        area: this.me.area,
        headline: this.worker.headline,
        skills: this.worker.skills,
        memberSince: p.memberSince,
        karma: { score: k.score, band: k.band, underReview: false },
        verification: { level: 0, badges: ['phone' as const] },
        passport: { ...p },
        shareUrl: `https://kredit.app/w/${userId}`,
        recentRatings: RECENT_RATINGS,
      };
    }
    const w = WORKERS.find((x) => x.id === userId);
    if (!w) throw notFound('Worker');
    return this.delay({
      userId: w.id,
      displayName: w.displayName,
      photoUrl: null,
      area: w.area,
      headline: w.headline,
      skills: w.skills,
      memberSince: w.memberSince,
      karma: { score: w.karma, band: bandFor(w.karma), underReview: !!w.onWatch },
      verification:
        w.karma >= 300
          ? { level: 2, badges: ['phone' as const, 'selfie' as const, 'id_seen' as const] }
          : { level: 1, badges: ['phone' as const, 'selfie' as const] },
      passport: {
        lifetimePaidJobs: w.lifetimePaidJobs,
        paidJobsLast7d: w.paidJobsLast7d,
        averageStars: w.averageStars,
        ratingsCount: w.ratingsCount,
        categories: w.skills.map((slug, i) => ({
          slug,
          jobs: Math.max(1, Math.round(w.lifetimePaidJobs / (i + 1.6))),
        })),
        firstJobAt: w.memberSince,
      },
      shareUrl: `https://kredit.app/w/${w.id}`,
      recentRatings: RECENT_RATINGS.map((r) => ({ ...r, rateeId: w.id })),
    });
  }

  // Events
  private attendees(eventId: string) {
    return this.attendance.get(eventId) ?? [];
  }
  async listEvents() {
    return this.delay(this.events.filter((e) => e.status === 'scheduled'));
  }
  async listMyEvents() {
    return this.delay({
      leading: this.events.filter((e) => e.leaderId === ME_ID),
      joined: this.events.filter((e) => this.attendees(e.id).some((a) => a.userId === ME_ID)),
    });
  }
  async getEvent(eventId: string): Promise<EventDetail> {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) throw notFound('Event');
    const list = this.attendees(eventId);
    const isLeader = event.leaderId === ME_ID;
    return this.delay({
      event,
      attendees: list.length,
      spotsLeft: Math.max(0, event.capacity - list.length),
      isLeader,
      myAttendance: list.find((a) => a.userId === ME_ID) ?? null,
      attendance: isLeader ? list : undefined,
    });
  }
  async createEvent(input: Parameters<KreditApi['createEvent']>[0]) {
    const event: CommunityEvent = {
      id: id('event'),
      leaderId: ME_ID,
      title: input.title,
      description: input.description ?? null,
      lat: input.location.lat,
      lng: input.location.lng,
      addressText: input.addressText ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      capacity: input.capacity,
      karmaPerPerson: input.karmaPerPerson,
      status: 'scheduled',
    };
    this.events.unshift(event);
    return this.delay(event);
  }
  async joinEvent(eventId: string) {
    const { event, spotsLeft, isLeader, myAttendance } = await this.getEvent(eventId);
    if (isLeader) throw rule('leader_cannot_join', 'You are leading this event');
    if (myAttendance) throw new ApiError(409, 'CONFLICT', 'You already joined this event');
    if (spotsLeft <= 0) throw rule('event_full', 'This event is full');
    this.attendance.set(eventId, [
      ...this.attendees(eventId),
      {
        eventId: event.id,
        userId: ME_ID,
        joinedAt: iso(),
        checkedInAt: null,
        checkInDistanceM: null,
        checkedOutAt: null,
      },
    ]);
  }
  async leaveEvent(eventId: string) {
    this.attendance.set(
      eventId,
      this.attendees(eventId).filter((a) => a.userId !== ME_ID),
    );
  }
  async getEventCodes(eventId: string) {
    const window = Math.floor(Date.now() / 60_000);
    const code = (dir: string) =>
      Array.from(`${eventId}:${dir}:${window}`)
        .reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
        .toString(36)
        .toUpperCase()
        .padStart(8, 'K')
        .slice(0, 10);
    return this.delay({ checkIn: code('in'), checkOut: code('out'), rotatesEverySeconds: 60 });
  }
  async checkIn(
    eventId: string,
    code: string,
    location: { lat: number; lng: number },
    direction: 'in' | 'out',
  ) {
    const { event, myAttendance } = await this.getEvent(eventId);
    if (!myAttendance) throw rule('not_joined', 'Join the event first');
    if (code.trim().length < 6) throw rule('wrong_code', 'That code is not right');
    const distance = haversineKm(location, event) * 1000;
    if (distance > 200)
      throw rule('too_far', `You are ${Math.round(distance)} m away. Come within 200 m.`);
    const updated = { ...myAttendance };
    if (direction === 'in') updated.checkedInAt = iso();
    else {
      if (!updated.checkedInAt) throw rule('not_checked_in', 'Check in first');
      updated.checkedOutAt = iso();
    }
    this.attendance.set(
      eventId,
      this.attendees(eventId).map((a) => (a.userId === ME_ID ? updated : a)),
    );
  }
  async completeEvent(eventId: string, absentUserIds: string[]) {
    const event = this.events.find((e) => e.id === eventId);
    if (!event) throw notFound('Event');
    const list = this.attendees(eventId);
    const awarded = list.filter((a) => a.checkedInAt && !absentUserIds.includes(a.userId)).length;
    event.status = 'completed';
    return this.delay({ attendees: list.length, awarded });
  }

  // Community features live in ./community.ts to keep this file readable.
  getProgress: KreditApi['getProgress'] = () => this.community.getProgress();
  offerRide: KreditApi['offerRide'] = (input) => this.community.offerRide(input);
  searchRides: KreditApi['searchRides'] = (query) => this.community.searchRides(query);
  /** Demo only: rides leaving soon anywhere, shown before a route is chosen. */
  upcomingRides = () => this.community.upcomingRides();
  listMyRides: KreditApi['listMyRides'] = () => this.community.listMyRides();
  getRide: KreditApi['getRide'] = (rideId) => this.community.getRide(rideId);
  requestSeat: KreditApi['requestSeat'] = (rideId, settle) =>
    this.community.requestSeat(rideId, settle);
  respondToSeat: KreditApi['respondToSeat'] = (rideId, bookingId, accept) =>
    this.community.respondToSeat(rideId, bookingId, accept);
  cancelSeat: KreditApi['cancelSeat'] = (rideId, bookingId) =>
    this.community.cancelSeat(rideId, bookingId);
  cancelRide: KreditApi['cancelRide'] = (rideId) => this.community.cancelRide(rideId);
  confirmArrival: KreditApi['confirmArrival'] = (rideId) => this.community.confirmArrival(rideId);
  createSkill: KreditApi['createSkill'] = (input) => this.community.createSkill(input);
  setSkillStatus: KreditApi['setSkillStatus'] = (listingId, status) =>
    this.community.setSkillStatus(listingId, status);
  searchSkills: KreditApi['searchSkills'] = (query) => this.community.searchSkills(query);
  listMySkills: KreditApi['listMySkills'] = () => this.community.listMySkills();
  requestSkill: KreditApi['requestSkill'] = (listingId, exchange, message) =>
    this.community.requestSkill(listingId, exchange, message);
  respondToSkill: KreditApi['respondToSkill'] = (sessionId, accept) =>
    this.community.respondToSkill(sessionId, accept);
  cancelSkill: KreditApi['cancelSkill'] = (sessionId) => this.community.cancelSkill(sessionId);
  completeSkill: KreditApi['completeSkill'] = (sessionId, stars) =>
    this.community.completeSkill(sessionId, stars);
  searchPlaces: KreditApi['searchPlaces'] = (query) => this.community.searchPlaces(query);
  addPlace: KreditApi['addPlace'] = (input) => this.community.addPlace(input);
  getPlace: KreditApi['getPlace'] = (placeId) => this.community.getPlace(placeId);
  reviewPlace: KreditApi['reviewPlace'] = (placeId, input) =>
    this.community.reviewPlace(placeId, input);
  reportContent: KreditApi['reportContent'] = (input) => this.community.reportContent(input);
}
