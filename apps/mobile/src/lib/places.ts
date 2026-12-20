import type { PlaceKind } from '@/api';

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  hotel: '🏨 Hotel',
  homestay: '🏡 Homestay',
  villa: '🏝️ Villa',
  restaurant: '🍛 Restaurant',
  shop: '🛍️ Shop',
  other: '📍 Other',
};

const TAG_LABEL: Record<string, string> = {
  clean: '✨ Clean',
  friendly_staff: '😊 Friendly staff',
  good_value: '👍 Good value',
  safe: '🛡️ Safe',
  good_food: '🍛 Good food',
  noisy: '🔊 Noisy',
  overpriced: '💸 Overpriced',
  dirty: '🧹 Not clean',
  pays_on_time: '⏰ Pays on time',
  fair_pay: '⚖️ Fair pay',
  respectful: '🙏 Respectful',
  safe_for_women: '👩 Safe for women',
  food_provided: '🍱 Food provided',
  late_payment: '⌛ Pays late',
  rude: '😠 Rude',
  unsafe: '⚠️ Unsafe',
};

export const tagLabel = (tag: string) => TAG_LABEL[tag] ?? tag.replace(/_/g, ' ');
export const NEGATIVE_TAGS = new Set([
  'noisy',
  'overpriced',
  'dirty',
  'late_payment',
  'rude',
  'unsafe',
]);
