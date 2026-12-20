export interface Category {
  slug: string;
  names: Record<string, string>;
  icon: string;
  minKarmaAmountPaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface CategoryRepository {
  listActive(): Promise<Category[]>;
  findBySlug(slug: string): Promise<Category | null>;
  existAll(slugs: string[]): Promise<boolean>;
}
