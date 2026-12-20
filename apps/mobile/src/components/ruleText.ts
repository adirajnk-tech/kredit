import type { Flag } from '@/api';

/** Plain-language names for fraud rules (see docs/product/fraud-and-risk.md). */
export const RULES: Record<
  string,
  { title: string; explain: (d: Record<string, unknown>) => string }
> = {
  impossible_travel: {
    title: 'Impossible travel',
    explain: (d) => `Moved ${d.km ?? '?'} km in ${d.minutes ?? '?'} min (${d.kmh ?? '?'} km/h).`,
  },
  mock_location: { title: 'Fake GPS app', explain: () => 'The phone reported a mocked location.' },
  start_far_from_task: {
    title: 'Started far from the job',
    explain: (d) =>
      `Start code entered ${Math.round(Number(d.distanceM ?? 0))} m from the job pin.`,
  },
  job_too_fast: {
    title: 'Job finished too fast',
    explain: (d) =>
      `A ₹${Math.round(Number(d.amountPaise ?? 0) / 100)} job took ${d.minutes ?? '?'} minutes.`,
  },
  amount_mismatch: {
    title: 'Amount far from budget',
    explain: () => 'Recorded amount is far from the agreed budget.',
  },
  new_account_burst: {
    title: 'New account, many jobs',
    explain: () => 'Many paid jobs within days of joining.',
  },
  volume_spike: {
    title: 'Unusual volume today',
    explain: (d) => `z-score ${d.z ?? '?'} against own history.`,
  },
  collusion_ring: {
    title: 'Possible collusion ring',
    explain: (d) =>
      `${d.members ?? '?'} accounts, ${d.internalJobs ?? '?'} jobs among themselves, ${Math.round(Number(d.insularity ?? 0) * 100)}% inward.`,
  },
  reciprocal_hiring: {
    title: 'Hiring each other back and forth',
    explain: () => 'Two accounts take turns hiring each other.',
  },
  shared_device: {
    title: 'Same phone on both sides',
    explain: () => 'Customer and worker used the same device.',
  },
  shared_upi: {
    title: 'Same UPI on both sides',
    explain: () => 'The payer and payee UPI IDs match.',
  },
};

export const ruleTitle = (f: Flag) => RULES[f.rule]?.title ?? f.rule.replace(/_/g, ' ');
export const ruleExplain = (f: Flag) =>
  RULES[f.rule]?.explain(f.details) ?? JSON.stringify(f.details);
