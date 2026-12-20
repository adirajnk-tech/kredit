/**
 * Small-sample statistics for reputation. Raw averages lie when there are few data points
 * (one 5-star job looks better than a hundred 4.9s), so every rate is estimated with a prior.
 */

/** Bayesian average: shrinks toward `prior` until there is enough evidence (IMDb-style). */
export function bayesianAverage(
  sum: number,
  count: number,
  prior: number,
  priorWeight: number,
): number {
  return (prior * priorWeight + sum) / (priorWeight + count);
}

/** Mean and variance of a Beta(successes + 1, failures + 1) posterior (uniform prior). */
export function betaPosterior(successes: number, failures: number) {
  const a = successes + 1;
  const b = failures + 1;
  const mean = a / (a + b);
  const variance = (a * b) / ((a + b) ** 2 * (a + b + 1));
  return { mean, variance };
}

/**
 * Upper confidence bound on a success rate: optimism in the face of uncertainty.
 * New workers with little history get a bonus that shrinks as evidence arrives, which gives
 * them a fair chance to be tried (the exploration side of the explore-exploit trade-off).
 */
export function upperConfidence(successes: number, failures: number, z = 1): number {
  const { mean, variance } = betaPosterior(successes, failures);
  return Math.min(1, mean + z * Math.sqrt(variance));
}

/** Wilson score lower bound, used where we must be conservative (for example badges). */
export function wilsonLowerBound(successes: number, total: number, z = 1.96): number {
  if (total === 0) return 0;
  const p = successes / total;
  const denominator = 1 + (z * z) / total;
  const centre = p + (z * z) / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total);
  return (centre - margin) / denominator;
}
