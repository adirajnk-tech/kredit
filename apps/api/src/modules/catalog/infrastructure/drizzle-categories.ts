import { and, asc, count, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { categories } from '../../../infrastructure/database/schema/index.js';
import type { CategoryRepository } from '../application/ports.js';

export class DrizzleCategoryRepository implements CategoryRepository {
  constructor(private readonly db: Db) {}

  listActive() {
    return this.db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.sortOrder), asc(categories.slug));
  }

  async findBySlug(slug: string) {
    const [row] = await this.db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
    return row ?? null;
  }

  async existAll(slugs: string[]) {
    const unique = [...new Set(slugs)];
    if (unique.length === 0) return true;
    const [row] = await this.db
      .select({ n: count() })
      .from(categories)
      .where(and(inArray(categories.slug, unique), eq(categories.isActive, true)));
    return (row?.n ?? 0) === unique.length;
  }
}
