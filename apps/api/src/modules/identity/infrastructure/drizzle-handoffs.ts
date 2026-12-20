import { eq, lt } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { authHandoffs } from '../../../infrastructure/database/schema/index.js';
import type { AuthHandoff, AuthHandoffRepository } from '../application/ports.js';

export class DrizzleAuthHandoffRepository implements AuthHandoffRepository {
  constructor(private readonly db: Db) {}

  async create(h: AuthHandoff, now: Date) {
    await this.db.delete(authHandoffs).where(lt(authHandoffs.expiresAt, now));
    await this.db.insert(authHandoffs).values({ ...h, createdAt: now });
  }

  async take(codeHash: string) {
    const [row] = await this.db
      .delete(authHandoffs)
      .where(eq(authHandoffs.codeHash, codeHash))
      .returning();
    return row
      ? {
          id: row.id,
          codeHash: row.codeHash,
          codeChallenge: row.codeChallenge,
          identityEnc: row.identityEnc,
          expiresAt: row.expiresAt,
        }
      : null;
  }
}
