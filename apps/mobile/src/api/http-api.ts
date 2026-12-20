import type { KreditApi } from './client';
import { ApiError } from './client';
import type { TokenStore } from './token-store';
import type { CommunityEvent, EventDetail, MeResponse, Problem, Session, Task } from './types';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Talks to the real KREDIT API. Access tokens live in memory; the refresh token is kept in
 * secure storage and rotated automatically when the access token expires.
 */
export class HttpApi implements KreditApi {
  readonly mode = 'live' as const;
  private accessToken: string | null = null;
  private refreshing: Promise<boolean> | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly tokens: TokenStore,
  ) {}

  private async request<T>(method: Method, path: string, body?: unknown, retry = true): Promise<T> {
    if (!this.accessToken && retry) await this.refresh();
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401 && retry && (await this.refresh())) {
      return this.request<T>(method, path, body, false);
    }
    if (response.status === 204) return undefined as T;
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw ApiError.from({
        status: response.status,
        code: 'ERROR',
        ...(json as Partial<Problem>),
      });
    }
    return json as T;
  }

  /** Rotates the refresh token once, even if many requests fail with 401 at the same time. */
  private refresh(): Promise<boolean> {
    this.refreshing ??= (async () => {
      const refreshToken = await this.tokens.get();
      if (!refreshToken) return false;
      const response = await fetch(`${this.baseUrl}/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        await this.tokens.clear();
        this.accessToken = null;
        return false;
      }
      await this.store((await response.json()) as Session);
      return true;
    })().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async store(session: Session) {
    this.accessToken = session.accessToken;
    await this.tokens.set(session.refreshToken);
  }

  private get = <T>(path: string) => this.request<T>('GET', `/v1${path}`);
  private post = <T>(path: string, body: unknown = {}) =>
    this.request<T>('POST', `/v1${path}`, body);
  private put = <T>(path: string, body: unknown) => this.request<T>('PUT', `/v1${path}`, body);
  private patch = <T>(path: string, body: unknown) => this.request<T>('PATCH', `/v1${path}`, body);
  private items = async <T>(path: string) => (await this.get<{ items: T[] }>(path)).items;

  async signIn(
    idToken: string,
    device: { fingerprint: string; platform: 'android' | 'ios' | 'web' },
  ) {
    const session = await this.request<Session>(
      'POST',
      '/v1/auth/sign-in',
      { idToken, device },
      false,
    );
    await this.store(session);
    return session;
  }

  startHandoff: KreditApi['startHandoff'] = (idToken, codeChallenge) =>
    this.request('POST', '/v1/auth/handoff', { idToken, codeChallenge }, false);

  async redeemHandoff(
    code: string,
    codeVerifier: string,
    device: { fingerprint: string; platform: 'android' | 'ios' | 'web' },
  ) {
    const session = await this.request<Session>(
      'POST',
      '/v1/auth/handoff/redeem',
      { code, codeVerifier, device },
      false,
    );
    await this.store(session);
    return session;
  }

  async signOut() {
    const refreshToken = await this.tokens.get();
    if (refreshToken) await this.post('/auth/sign-out', { refreshToken }).catch(() => undefined);
    this.accessToken = null;
    await this.tokens.clear();
  }

  getMe = () => this.get<MeResponse>('/me');
  updateMe: KreditApi['updateMe'] = (patch) => this.request('PATCH', '/v1/me', patch);
  upsertWorkerProfile: KreditApi['upsertWorkerProfile'] = (input) =>
    this.put('/me/worker-profile', input);
  setAvailability: KreditApi['setAvailability'] = (isAvailable, location) =>
    this.put('/me/availability', { isAvailable, location });
  recordConsent: KreditApi['recordConsent'] = async (purpose, granted, version) => {
    await this.post('/me/consents', { purpose, granted, version });
  };
  syncContacts: KreditApi['syncContacts'] = (phones) => this.put('/me/contacts', { phones });
  deleteAccount = async () => {
    await this.request('DELETE', '/v1/me');
    this.accessToken = null;
    await this.tokens.clear();
  };

  exportMyData = () => this.get<unknown>('/me/export');
  setEmergencyContact: KreditApi['setEmergencyContact'] = (contact) =>
    this.put('/me/emergency-contact', { contact });

  sos: KreditApi['sos'] = (location, taskId) =>
    this.post('/me/sos', {
      lat: location.lat,
      lng: location.lng,
      accuracyM: location.accuracyM ?? null,
      taskId: taskId ?? null,
    });

  getVerification: KreditApi['getVerification'] = () => this.get('/me/verification');
  uploadPhoto: KreditApi['uploadPhoto'] = async (purpose, uri) => {
    const file = await (await fetch(uri)).blob();
    const contentType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      ? file.type
      : 'image/jpeg';
    const ticket = await this.post<{
      uploadUrl: string;
      headers: Record<string, string>;
      publicUrl: string;
    }>('/uploads', { purpose, contentType });
    const put = await fetch(ticket.uploadUrl, {
      method: 'PUT',
      headers: { ...ticket.headers, 'content-type': contentType },
      body: file,
    });
    if (!put.ok) throw new ApiError(put.status, 'UPLOAD_FAILED', 'Photo upload failed. Try again.');
    return ticket.publicUrl;
  };
  submitSelfie: KreditApi['submitSelfie'] = (photoUrl) =>
    this.post('/me/verification/selfie', { photoUrl });
  submitPoliceCertificate: KreditApi['submitPoliceCertificate'] = (photoUrl, reference) =>
    this.post('/me/verification/police', { photoUrl, reference: reference || null });
  vouchFor: KreditApi['vouchFor'] = async (workerId) => {
    await this.post(`/workers/${workerId}/vouch`);
  };

  listTickets: KreditApi['listTickets'] = () => this.items('/support/tickets');
  getTicket: KreditApi['getTicket'] = (id) => this.get(`/support/tickets/${id}`);
  openTicket: KreditApi['openTicket'] = (kind, subject, body) =>
    this.post('/support/tickets', { kind, subject, body });
  replyToTicket: KreditApi['replyToTicket'] = async (id, body) => {
    await this.post(`/support/tickets/${id}/messages`, { body });
  };

  listCategories: KreditApi['listCategories'] = () => this.items('/categories');

  postTask: KreditApi['postTask'] = (input) => this.post('/tasks', input);
  listTasks = (as: 'customer' | 'worker') => this.items<Task>(`/tasks?as=${as}&limit=50`);
  getTask: KreditApi['getTask'] = (id) => this.get(`/tasks/${id}`);
  suggestWorkers: KreditApi['suggestWorkers'] = (id) =>
    this.items(`/tasks/${id}/suggested-workers`);
  sendOffers: KreditApi['sendOffers'] = async (id, workerIds) =>
    (await this.post<{ items: never[] }>(`/tasks/${id}/offers`, { workerIds })).items;
  cancelTask: KreditApi['cancelTask'] = (id, reason = '') =>
    this.post(`/tasks/${id}/cancel`, { reason });
  getCodes: KreditApi['getCodes'] = (id) => this.get(`/tasks/${id}/codes`);
  startTask: KreditApi['startTask'] = (id, code, deviceLocation) =>
    this.post(`/tasks/${id}/start`, { code, location: deviceLocation });
  completeTask: KreditApi['completeTask'] = (id, code, deviceLocation) =>
    this.post(`/tasks/${id}/complete`, { code, location: deviceLocation });
  reportNoShow: KreditApi['reportNoShow'] = (id) => this.post(`/tasks/${id}/no-show`);
  listMessages: KreditApi['listMessages'] = (id) => this.items(`/tasks/${id}/messages`);
  sendMessage: KreditApi['sendMessage'] = (id, body) =>
    this.post(`/tasks/${id}/messages`, { body });

  listOffers: KreditApi['listOffers'] = () => this.items('/offers');
  respondToOffer: KreditApi['respondToOffer'] = async (offerId, accept) => {
    await this.post(`/offers/${offerId}/${accept ? 'accept' : 'decline'}`);
  };

  getPaymentInstructions: KreditApi['getPaymentInstructions'] = (id) =>
    this.get(`/tasks/${id}/payment-instructions`);
  reportPayment: KreditApi['reportPayment'] = (id, amountPaise, upiReference) =>
    this.post(`/tasks/${id}/payment`, { amountPaise, upiReference });
  confirmPayment: KreditApi['confirmPayment'] = async (id, received, note) => {
    await this.post(`/tasks/${id}/payment/confirm`, { received, note });
  };

  rate: KreditApi['rate'] = (id, stars, tags, comment) =>
    this.post(`/tasks/${id}/ratings`, { stars, tags, comment: comment || null });
  listRatings: KreditApi['listRatings'] = (id) => this.items(`/tasks/${id}/ratings`);
  raiseDispute: KreditApi['raiseDispute'] = async (id, kind, description) => {
    await this.post(`/tasks/${id}/disputes`, { kind, description });
  };

  getKarma: KreditApi['getKarma'] = () => this.get('/me/karma');
  getPassport: KreditApi['getPassport'] = () => this.get('/me/passport');
  getPublicWorker: KreditApi['getPublicWorker'] = (id) => this.get(`/public/workers/${id}`);

  listEvents: KreditApi['listEvents'] = (near) =>
    this.items<CommunityEvent>(`/events?lat=${near.lat}&lng=${near.lng}&radiusKm=25`);
  listMyEvents: KreditApi['listMyEvents'] = () => this.get('/events/mine');
  getEvent = (id: string) => this.get<EventDetail>(`/events/${id}`);
  createEvent: KreditApi['createEvent'] = (input) => this.post('/events', input);
  joinEvent: KreditApi['joinEvent'] = async (id) => {
    await this.post(`/events/${id}/join`);
  };
  leaveEvent: KreditApi['leaveEvent'] = async (id) => {
    await this.post(`/events/${id}/leave`);
  };
  getEventCodes: KreditApi['getEventCodes'] = (id) => this.get(`/events/${id}/codes`);
  checkIn: KreditApi['checkIn'] = async (id, code, location, direction) => {
    await this.post(`/events/${id}/check-in`, { code, location, direction });
  };
  completeEvent: KreditApi['completeEvent'] = (id, absentUserIds) =>
    this.post(`/events/${id}/complete`, { absentUserIds });

  getProgress: KreditApi['getProgress'] = () => this.get('/me/progress');

  offerRide: KreditApi['offerRide'] = (input) =>
    this.post('/rides', { ...input, costShareOnly: true });
  searchRides: KreditApi['searchRides'] = ({ from, to, date }) =>
    this.items(
      `/rides?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}${
        date ? `&date=${encodeURIComponent(date)}` : ''
      }`,
    );
  listMyRides: KreditApi['listMyRides'] = () => this.get('/rides/mine');
  getRide: KreditApi['getRide'] = (id) => this.get(`/rides/${id}`);
  requestSeat: KreditApi['requestSeat'] = (rideId, settle) =>
    this.post(`/rides/${rideId}/book`, { settle });
  respondToSeat: KreditApi['respondToSeat'] = (rideId, bookingId, accept) =>
    this.post(`/rides/${rideId}/bookings/${bookingId}/${accept ? 'accept' : 'decline'}`);
  cancelSeat: KreditApi['cancelSeat'] = (rideId, bookingId) =>
    this.post(`/rides/${rideId}/bookings/${bookingId}/cancel`);
  cancelRide: KreditApi['cancelRide'] = async (rideId) => {
    await this.post(`/rides/${rideId}/cancel`);
  };
  confirmArrival: KreditApi['confirmArrival'] = (rideId) => this.post(`/rides/${rideId}/arrived`);

  createSkill: KreditApi['createSkill'] = (input) => this.post('/skills', input);
  setSkillStatus: KreditApi['setSkillStatus'] = (id, status) =>
    this.patch(`/skills/${id}`, { status });
  searchSkills: KreditApi['searchSkills'] = ({ near, q, exchange }) =>
    this.items(
      `/skills?lat=${near.lat}&lng=${near.lng}${q ? `&q=${encodeURIComponent(q)}` : ''}${
        exchange ? `&exchange=${exchange}` : ''
      }`,
    );
  listMySkills: KreditApi['listMySkills'] = () => this.get('/skills/mine');
  requestSkill: KreditApi['requestSkill'] = (listingId, exchange, message) =>
    this.post(`/skills/${listingId}/request`, { exchange, message });
  respondToSkill: KreditApi['respondToSkill'] = async (id, accept) => {
    await this.post(`/skill-sessions/${id}/${accept ? 'accept' : 'decline'}`);
  };
  cancelSkill: KreditApi['cancelSkill'] = async (id) => {
    await this.post(`/skill-sessions/${id}/cancel`);
  };
  completeSkill: KreditApi['completeSkill'] = async (id, stars) => {
    await this.post(`/skill-sessions/${id}/complete`, { stars });
  };

  searchPlaces: KreditApi['searchPlaces'] = ({ near, q, kind }) =>
    this.items(
      `/places?lat=${near.lat}&lng=${near.lng}${q ? `&q=${encodeURIComponent(q)}` : ''}${
        kind ? `&kind=${kind}` : ''
      }`,
    );
  addPlace: KreditApi['addPlace'] = (input) => this.post('/places', input);
  getPlace: KreditApi['getPlace'] = (id) => this.get(`/places/${id}`);
  reviewPlace: KreditApi['reviewPlace'] = (id, input) => this.post(`/places/${id}/reviews`, input);
  reportContent: KreditApi['reportContent'] = (input) => this.post('/reports', input);
}
