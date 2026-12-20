import type { TicketKind } from '@/api';

/** Kinds of request a person can raise, in the order shown. */
export const KINDS: { kind: TicketKind; label: string; hint: string }[] = [
  { kind: 'help', label: 'Help with the app', hint: 'Something is not working or unclear' },
  {
    kind: 'safety',
    label: 'Safety concern',
    hint: 'Someone made you feel unsafe. We reply within a day.',
  },
  { kind: 'grievance', label: 'Complaint', hint: 'About a person, a job, or KREDIT itself' },
  { kind: 'data_correction', label: 'Correct my data', hint: 'Something about you is wrong' },
  {
    kind: 'data_access',
    label: 'What data do you have?',
    hint: 'Tip: Privacy and data → Download',
  },
  {
    kind: 'data_erasure',
    label: 'Erase specific data',
    hint: 'Or delete the whole account in Privacy and data',
  },
  {
    kind: 'consent_withdrawal',
    label: 'Withdraw a consent',
    hint: 'Most can be switched off in Privacy and data',
  },
];

export const STATUS_LABEL = {
  open: { label: 'Open', tone: 'warning' },
  waiting_on_user: { label: 'Waiting for you', tone: 'info' },
  resolved: { label: 'Resolved', tone: 'success' },
} as const;
