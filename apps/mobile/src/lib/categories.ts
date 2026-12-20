import { useEffect, useState } from 'react';
import { api, type Category } from '@/api';

let cache: Category[] | null = null;

/** Category list, loaded once per app session. */
export function useCategories(): Category[] {
  const [items, setItems] = useState<Category[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    api.listCategories().then((c) => {
      cache = c;
      setItems(c);
    });
  }, []);
  return items;
}

const ICONS: Record<string, string> = {
  baby: '🍼',
  bike: '🛵',
  'book-open': '📚',
  bricks: '🧱',
  broom: '🧹',
  bug: '🪲',
  'chef-hat': '🍳',
  droplet: '💧',
  hammer: '🔨',
  'hard-hat': '👷',
  'heart-handshake': '🤝',
  home: '🏡',
  leaf: '🌿',
  package: '📦',
  'paint-roller': '🎨',
  'palm-tree': '🌴',
  'party-popper': '🎉',
  scissors: '✂️',
  shirt: '👕',
  snowflake: '❄️',
  sparkles: '✨',
  tool: '🛠️',
  waves: '🏊',
  wrench: '🔧',
  zap: '⚡',
};

export const categoryIcon = (c: Category | undefined) => (c ? (ICONS[c.icon] ?? '🧰') : '🧰');

export function categoryName(
  categories: Category[],
  slug: string,
  language: 'en' | 'hi' | 'kok' | 'mr' = 'en',
) {
  const c = categories.find((x) => x.slug === slug);
  return c ? c.names[language] || c.names.en : slug.replace(/-/g, ' ');
}
