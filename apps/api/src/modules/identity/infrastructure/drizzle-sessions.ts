import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { sessions } from '../../../infrastructure/database/schema/index.js';
import type { Session, SessionRepository } from '../application/ports.js';

export class DrizzleSessionRepository implements SessionRepository {
  constructor(private readonly db: Db) {}

  async create(session: Parameters<SessionRepository['create']>[0]) {
    await this.db.insert(sessions).values(session);
  }

  async findByTokenHash(tokenHash: string): Promise<Session | null> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);
    return row ?? null;
  }

  async markRotated(id: string, now: Date) {
    const rows = await this.db
      .update(sessions)
      .set({ rotatedAt: now })
      .where(and(eq(sessions.id, id), isNull(sessions.rotatedAt), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.length === 1;
  }

  async revokeFamily(familyId: string, now: Date) {
    await this.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
  }

  async revokeAllForUser(userId: string, now: Date) {
    await this.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }
}
