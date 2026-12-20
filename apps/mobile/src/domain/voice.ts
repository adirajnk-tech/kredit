/**
 * Understands short spoken requests in English, Hindi and Hinglish ("plumber chahiye",
 * "mujhe Mapusa jaana hai"). Simple keyword rules on purpose: they run on the phone, cost
 * nothing, work offline and are easy to extend. The first matching rule wins, so safety comes
 * first.
 */
export type VoiceIntent =
  | { kind: 'sos' }
  | { kind: 'post_job'; category: string | null }
  | { kind: 'read_offers' }
  | { kind: 'read_karma' }
  | { kind: 'open'; screen: 'rides' | 'skills' | 'places' | 'events' | 'jobs' | 'help' | 'verify' }
  | { kind: 'unknown' };

/** Words that name a job category, in English, Hinglish and Hindi. */
const CATEGORY_WORDS: [string, string[]][] = [
  ['plumber', ['plumber', 'plumbing', 'tap', 'leak', 'nal', 'pipe', 'प्लंबर', 'नल']],
  [
    'electrician',
    ['electrician', 'wiring', 'light', 'fan', 'switch', 'bijli', 'बिजली', 'इलेक्ट्रीशियन'],
  ],
  ['ac-repair', ['ac', 'air conditioner', 'एसी']],
  ['house-cleaning', ['cleaning', 'clean', 'safai', 'jhadu', 'सफ़ाई', 'सफाई']],
  ['villa-housekeeping', ['housekeeping', 'villa']],
  ['cook', ['cook', 'cooking', 'khana', 'rasoi', 'खाना', 'रसोइया']],
  ['carpenter', ['carpenter', 'furniture', 'door', 'badhai', 'बढ़ई']],
  ['painter', ['painter', 'paint', 'painting', 'पेंटर']],
  ['gardening', ['garden', 'gardener', 'mali', 'माली', 'बागवानी']],
  ['pool-cleaning', ['pool']],
  ['coconut-plucking', ['coconut', 'nariyal', 'नारियल']],
  ['moving-help', ['shifting', 'moving', 'samaan', 'सामान']],
  ['babysitting', ['babysitter', 'baby', 'bachcha', 'बच्चे']],
  ['elder-care', ['elder', 'old age', 'buzurg', 'बुज़ुर्ग']],
  ['tutoring', ['tuition', 'tutor', 'ट्यूशन']],
  ['bike-scooter-repair', ['bike repair', 'scooter repair', 'puncture']],
  ['laundry-ironing', ['laundry', 'ironing', 'istri', 'इस्त्री']],
];

const has = (text: string, words: string[]) =>
  words.some((w) => (/^[a-z ]+$/.test(w) ? new RegExp(`\\b${w}\\b`).test(text) : text.includes(w)));

export function categoryFrom(text: string): string | null {
  const t = normalize(text);
  return CATEGORY_WORDS.find(([, words]) => has(t, words))?.[0] ?? null;
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function parseIntent(raw: string): VoiceIntent {
  const t = normalize(raw);
  if (!t) return { kind: 'unknown' };
  if (
    has(t, [
      'sos',
      'emergency',
      'bachao',
      'danger',
      'police',
      'ambulance',
      'बचाओ',
      'मदद करो',
      'खतरा',
    ])
  ) {
    return { kind: 'sos' };
  }
  if (has(t, ['karma', 'level', 'badge', 'badges', 'score', 'कर्म'])) return { kind: 'read_karma' };
  if (has(t, ['offer', 'offers', 'new job', 'new jobs', 'kaam hai', 'any work', 'ऑफ़र'])) {
    return { kind: 'read_offers' };
  }
  if (
    has(t, [
      'ride',
      'lift',
      'carpool',
      'jaana',
      'jana',
      'going to',
      'drop',
      'सवारी',
      'जाना',
      'लिफ्ट',
    ])
  ) {
    return { kind: 'open', screen: 'rides' };
  }
  if (has(t, ['learn', 'teach', 'skill', 'skills', 'sikhna', 'sikhana', 'सीखना', 'सिखाना'])) {
    return { kind: 'open', screen: 'skills' };
  }
  if (has(t, ['hotel', 'homestay', 'rate', 'rating', 'review', 'restaurant', 'होटल'])) {
    return { kind: 'open', screen: 'places' };
  }
  if (has(t, ['event', 'events', 'clean up', 'cleanup', 'drive']))
    return { kind: 'open', screen: 'events' };
  if (has(t, ['verify', 'verification', 'selfie', 'police certificate'])) {
    return { kind: 'open', screen: 'verify' };
  }
  const category = categoryFrom(t);
  if (category || has(t, ['need', 'hire', 'book', 'post', 'chahiye', 'chaiye', 'चाहिए', 'बुलाना'])) {
    return { kind: 'post_job', category };
  }
  if (has(t, ['my jobs', 'jobs', 'kaam', 'काम'])) return { kind: 'open', screen: 'jobs' };
  if (has(t, ['help', 'support', 'complaint', 'problem', 'sahayata', 'सहायता', 'शिकायत'])) {
    return { kind: 'open', screen: 'help' };
  }
  return { kind: 'unknown' };
}

/** Example phrases shown on the voice screen. */
export const VOICE_EXAMPLES = [
  'I need a plumber',
  'Read my offers',
  'What is my Karma?',
  'Mujhe Mapusa jaana hai',
  'English sikhna hai',
  'Rate a hotel',
];
