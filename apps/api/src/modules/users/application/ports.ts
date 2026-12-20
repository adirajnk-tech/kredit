import type { Role } from '../../../shared/domain/types.js';
import type { ConsentPurpose, User, WorkerProfile } from '../domain/user.js';

export interface NewUser {
  id: string;
  authSubject: string;
  phoneE164: string | null;
  phoneHash: string | null;
  email: string | null;
  displayName: string | null;
  createdAt: Date;
}

export type UserPatch = Partial<
  Pick<
    User,
    | 'displayName'
    | 'photoUrl'
    | 'language'
    | 'area'
    | 'homeLat'
    | 'homeLng'
    | 'roles'
    | 'status'
    | 'karmaFrozen'
    | 'email'
    | 'phoneE164'
    | 'phoneHash'
    | 'birthYear'
    | 'adultDeclaredAt'
    | 'lastActiveAt'
    | 'inactivityWarnedAt'
    | 'emergencyContactName'
    | 'emergencyContactEnc'
  >
>;

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByAuthSubject(subject: string): Promise<User | null>;
  findByPhone(phoneE164: string): Promise<User | null>;
  create(user: NewUser): Promise<User>;
  update(id: string, patch: UserPatch, now: Date): Promise<User>;
  addRole(id: string, role: Role, now: Date): Promise<User>;
  /** Removes personal data and marks the account deleted. Ledger rows keep the pseudonymous id. */
  anonymize(id: string, now: Date): Promise<void>;
  /** Active accounts last seen before `before`, for the inactivity erasure job. */
  listInactive(before: Date, warned: boolean, limit: number): Promise<User[]>;
}

export type WorkerProfilePatch = Partial<Omit<WorkerProfile, 'userId' | 'createdAt' | 'updatedAt'>>;

export interface WorkerProfileRepository {
  findByUserId(userId: string): Promise<WorkerProfile | null>;
  findByUpiVpa(vpa: string): Promise<WorkerProfile | null>;
  upsert(userId: string, patch: WorkerProfilePatch, now: Date): Promise<WorkerProfile>;
  deleteForUser(userId: string): Promise<void>;
}

export interface DeviceRepository {
  touch(input: {
    id: string;
    userId: string;
    fingerprintHash: string;
    platform: string | null;
    pushToken: string | null;
    now: Date;
  }): Promise<void>;
  /** True when both users have been seen on the same device. */
  shareDevice(userA: string, userB: string): Promise<boolean>;
}

export interface ConsentRecord {
  purpose: ConsentPurpose;
  version: string;
  granted: boolean;
  createdAt: Date;
}

export interface ConsentRepository {
  record(input: {
    id: string;
    userId: string;
    purpose: ConsentPurpose;
    version: string;
    granted: boolean;
    now: Date;
  }): Promise<void>;
  latest(userId: string): Promise<ConsentRecord[]>;
  isGranted(userId: string, purpose: ConsentPurpose): Promise<boolean>;
}

export interface ContactRepository {
  replaceAll(ownerId: string, phoneHashes: string[], now: Date): Promise<number>;
  deleteAll(ownerId: string): Promise<void>;
  count(ownerId: string): Promise<number>;
}
