import { and, count, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  consents,
  contactHashes,
  devices,
  locationPings,
  users,
  verifications,
  vouches,
  workerProfiles,
} from '../../../infrastructure/database/schema/index.js';
import type { Role } from '../../../shared/domain/types.js';
import type {
  ConsentRecord,
  ConsentRepository,
  ContactRepository,
  DeviceRepository,
  NewUser,
  UserPatch,
  UserRepository,
  WorkerProfilePatch,
  WorkerProfileRepository,
} from '../application/ports.js';
import type { ConsentPurpose, User, WorkerProfile } from '../domain/user.js';

const toUser = (row: typeof users.$inferSelect): User => ({
  ...row,
  language: row.language as User['language'],
  roles: row.roles as Role[],
  status: row.status as User['status'],
});

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string) {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? toUser(row) : null;
  }

  async findByAuthSubject(subject: string) {
    const [row] = await this.db.select().from(users).where(eq(users.authSubject, subject)).limit(1);
    return row ? toUser(row) : null;
  }

  async findByPhone(phoneE164: string) {
    const [row] = await this.db.select().from(users).where(eq(users.phoneE164, phoneE164)).limit(1);
    return row ? toUser(row) : null;
  }

  async create(user: NewUser) {
    const [row] = await this.db
      .insert(users)
      .values({ ...user, updatedAt: user.createdAt })
      .returning();
    return toUser(row!);
  }

  async update(id: string, patch: UserPatch, now: Date) {
    const [row] = await this.db
      .update(users)
      .set({ ...patch, updatedAt: now })
      .where(eq(users.id, id))
      .returning();
    return toUser(row!);
  }

  async addRole(id: string, role: Role, now: Date) {
    const [row] = await this.db
      .update(users)
      .set({
        roles: sql`(select array_agg(distinct r) from unnest(${users.roles} || ARRAY[${role}]::text[]) as r)`,
        updatedAt: now,
      })
      .where(eq(users.id, id))
      .returning();
    return toUser(row!);
  }

  async anonymize(id: string, now: Date) {
    await this.db
      .update(users)
      .set({
        authSubject: `deleted:${id}`,
        phoneE164: null,
        phoneHash: null,
        email: null,
        displayName: null,
        photoUrl: null,
        area: null,
        homeLat: null,
        homeLng: null,
        birthYear: null,
        emergencyContactName: null,
        emergencyContactEnc: null,
        status: 'deleted',
        deletedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, id));
    // Location trails are personal data with no value to anyone else's history.
    await this.db.delete(locationPings).where(eq(locationPings.userId, id));
    // Verification photos and vouches are personal; the badges go with the account.
    await this.db.delete(verifications).where(eq(verifications.userId, id));
    await this.db.delete(vouches).where(or(eq(vouches.voucherId, id), eq(vouches.workerId, id)));
  }

  async listInactive(before: Date, warned: boolean, limit: number) {
    const rows = await this.db
      .select()
      .from(users)
      .where(
        and(
          ne(users.status, 'deleted'),
          lt(sql`coalesce(${users.lastActiveAt}, ${users.createdAt})`, before),
          warned ? isNotNull(users.inactivityWarnedAt) : isNull(users.inactivityWarnedAt),
        ),
      )
      .limit(limit);
    return rows.map(toUser);
  }
}

const toWorker = (row: typeof workerProfiles.$inferSelect): WorkerProfile => ({ ...row });

export class DrizzleWorkerProfileRepository implements WorkerProfileRepository {
  constructor(private readonly db: Db) {}

  async findByUserId(userId: string) {
    const [row] = await this.db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.userId, userId))
      .limit(1);
    return row ? toWorker(row) : null;
  }

  async findByUpiVpa(vpa: string) {
    const [row] = await this.db
      .select()
      .from(workerProfiles)
      .where(eq(workerProfiles.upiVpa, vpa))
      .limit(1);
    return row ? toWorker(row) : null;
  }

  async upsert(userId: string, patch: WorkerProfilePatch, now: Date) {
    const [row] = await this.db
      .insert(workerProfiles)
      .values({ userId, ...patch, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: workerProfiles.userId, set: { ...patch, updatedAt: now } })
      .returning();
    return toWorker(row!);
  }

  async deleteForUser(userId: string) {
    await this.db.delete(workerProfiles).where(eq(workerProfiles.userId, userId));
  }
}

export class DrizzleDeviceRepository implements DeviceRepository {
  constructor(private readonly db: Db) {}

  async touch(input: Parameters<DeviceRepository['touch']>[0]) {
    await this.db
      .insert(devices)
      .values({
        id: input.id,
        userId: input.userId,
        fingerprintHash: input.fingerprintHash,
        platform: input.platform,
        pushToken: input.pushToken,
        firstSeenAt: input.now,
        lastSeenAt: input.now,
      })
      .onConflictDoUpdate({
        target: [devices.userId, devices.fingerprintHash],
        set: { lastSeenAt: input.now, pushToken: input.pushToken, platform: input.platform },
      });
  }

  async shareDevice(userA: string, userB: string) {
    const rows = await this.db
      .select({ fingerprint: devices.fingerprintHash })
      .from(devices)
      .where(inArray(devices.userId, [userA, userB]))
      .groupBy(devices.fingerprintHash)
      .having(sql`count(distinct ${devices.userId}) > 1`)
      .limit(1);
    return rows.length > 0;
  }
}

export class DrizzleConsentRepository implements ConsentRepository {
  constructor(private readonly db: Db) {}

  async record(input: Parameters<ConsentRepository['record']>[0]) {
    await this.db.insert(consents).values({
      id: input.id,
      userId: input.userId,
      purpose: input.purpose,
      version: input.version,
      granted: input.granted,
      createdAt: input.now,
    });
  }

  async latest(userId: string): Promise<ConsentRecord[]> {
    const rows = await this.db
      .selectDistinctOn([consents.purpose])
      .from(consents)
      .where(eq(consents.userId, userId))
      .orderBy(consents.purpose, desc(consents.createdAt));
    return rows.map((r) => ({
      purpose: r.purpose as ConsentPurpose,
      version: r.version,
      granted: r.granted,
      createdAt: r.createdAt,
    }));
  }

  async isGranted(userId: string, purpose: ConsentPurpose) {
    const [row] = await this.db
      .select({ granted: consents.granted })
      .from(consents)
      .where(and(eq(consents.userId, userId), eq(consents.purpose, purpose)))
      .orderBy(desc(consents.createdAt))
      .limit(1);
    return row?.granted ?? false;
  }
}

export class DrizzleContactRepository implements ContactRepository {
  constructor(private readonly db: Db) {}

  async replaceAll(ownerId: string, phoneHashes: string[], now: Date) {
    await this.db.delete(contactHashes).where(eq(contactHashes.ownerId, ownerId));
    const unique = [...new Set(phoneHashes)];
    for (let i = 0; i < unique.length; i += 500) {
      await this.db
        .insert(contactHashes)
        .values(
          unique.slice(i, i + 500).map((phoneHash) => ({ ownerId, phoneHash, createdAt: now })),
        );
    }
    return unique.length;
  }

  async deleteAll(ownerId: string) {
    await this.db.delete(contactHashes).where(eq(contactHashes.ownerId, ownerId));
  }

  async count(ownerId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(contactHashes)
      .where(eq(contactHashes.ownerId, ownerId));
    return row?.n ?? 0;
  }
}
