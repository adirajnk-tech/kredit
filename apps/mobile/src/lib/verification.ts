import type { VerificationBadge } from '@/api';

/** Plain labels for verification badges, shown on Karma cards and the verification screen. */
export const BADGE_LABEL: Record<VerificationBadge, string> = {
  phone: '📱 Phone verified',
  selfie: '🤳 Selfie checked',
  id_seen: '🪪 ID seen in person',
  police: '👮 Police verified',
  vouched: '🤝 Vouched by 3 workers',
  host_verified: '🏡 Verified host',
};
