// Copy of apps/api/src/modules/trust-safety/domain/scam-detector.ts so the demo behaves like the server.
/**
 * Spots the language of common job scams in chat, in English and in Hindi, Konkani and Marathi
 * written in Latin letters (how most people type on WhatsApp). Messages are still delivered, so a
 * false alarm costs nothing, but the reader sees a plain warning and payment or OTP requests raise
 * a flag for review. KREDIT never asks anyone to pay to get work.
 */
export type ScamSignal = 'payment_request' | 'otp_request' | 'link' | 'upi_id' | 'phone_number';

const PATTERNS: Record<ScamSignal, RegExp[]> = {
  payment_request: [
    /\b(registration|joining|processing|booking|security|gate ?pass|uniform|training|kit)\s*(fee|fees|charge|charges|amount|money|deposit)\b/i,
    /\b(deposit|advance|token amount|caution money)\b/i,
    /\b(pay|send|transfer)\s+(me\s+)?(first|before|advance|rs\.?|₹|\d)/i,
    /\b(paise|paisa|paisay|rupaye|rupay)\s*(bhejo|bhej|daal|dalo|jama|ghal|ghala|pathav)/i,
    /\b(pehle|aadhi|adhi|first)\s*(payment|paise|paisa)\b/i,
    /\bfee\b/i,
  ],
  otp_request: [
    /\botp\b/i,
    /\bone[\s-]?time[\s-]?(password|code|pin)\b/i,
    /\b(code|pin)\s*(bhejo|bhej|batao|bata|sango|share|send|tell)\b/i,
    /\b(share|send|tell)\s+(me\s+)?(the\s+)?(code|pin)\b/i,
    /\bupi\s*pin\b/i,
  ],
  link: [/\bhttps?:\/\/\S+/i, /\bwww\.\S+/i, /\b(bit\.ly|tinyurl\.com|wa\.me|t\.me)\/\S*/i],
  upi_id: [
    /\b[a-z0-9._-]{2,}@(ok[a-z]+|ybl|ibl|axl|paytm|upi|apl|ptyes|ptsbi|ptaxis|pthdfc|[a-z]{3,12}bank)\b/i,
  ],
  phone_number: [/(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/],
};

export const SCAM_WARNINGS: Record<ScamSignal, string> = {
  payment_request:
    'This message asks for money before work. KREDIT never asks you to pay a fee, deposit or advance to get a job. Do not pay.',
  otp_request:
    'Never share an OTP, PIN or code you received by SMS, except the KREDIT start and finish codes inside a job.',
  link: 'Be careful with links. KREDIT will never send you a link to log in or pay.',
  upi_id: 'Pay only after the work is done, and record the payment in KREDIT so it counts.',
  phone_number: 'Keep the conversation in KREDIT. Chats here protect you if something goes wrong.',
};

/** Signals serious enough to put the sender in front of a reviewer. */
export const FLAGGED_SIGNALS: readonly ScamSignal[] = ['payment_request', 'otp_request'];

export interface MessageAssessment {
  signals: ScamSignal[];
  /** The single most important warning to show the reader, or null. */
  warning: string | null;
}

/** Order of importance when picking one warning to show. */
const PRIORITY: ScamSignal[] = ['payment_request', 'otp_request', 'link', 'upi_id', 'phone_number'];

export function assessMessage(
  text: string,
  opts: { jobCodeContext?: boolean } = {},
): MessageAssessment {
  const signals = PRIORITY.filter((signal) => PATTERNS[signal].some((p) => p.test(text)));
  // Inside a started job people legitimately say "share the code" for the KREDIT start/finish code.
  const relevant = opts.jobCodeContext
    ? signals.filter((s) => s !== 'otp_request' || /\b(otp|upi\s*pin|one[\s-]?time)\b/i.test(text))
    : signals;
  const top = relevant[0];
  return { signals: relevant, warning: top ? SCAM_WARNINGS[top] : null };
}
