/**
 * Collusion ring detection on the hiring graph.
 *
 * Nodes are accounts; an edge is a confirmed paid job between a customer and a worker in the
 * last 30 days. Honest workers serve many unrelated customers, so their part of the graph is
 * open. A ring that fakes jobs to farm Karma forms a small, closed cluster: most of its members'
 * jobs stay inside the group. We find clusters with union-find (connected components over the
 * suspicious-edge subgraph) and measure insularity:
 *
 *   insularity = jobs inside the group / all jobs involving group members
 *
 * A loyal-customer star (one worker, many regular customers) is honest, so a ring must also
 * contain at least one member who both hires and works inside the group: fake rings swap roles
 * to move Karma around. Pure customer-to-worker repetition is already neutralised by the
 * repeat-pair cap in the Karma engine.
 *
 * Reciprocal hiring (A hires B and B hires A) is a strong signal on its own.
 */

export interface PaidEdge {
  customerId: string;
  workerId: string;
}

export const RING_POLICY = {
  minGroupSize: 3,
  maxGroupSize: 8,
  minInsularity: 0.7,
  /** A ring needs at least this many internal jobs to be worth a review. */
  minInternalJobs: 4,
  /** Only pairs with at least this many jobs are treated as "close" ties when clustering. */
  closeTieJobs: 2,
} as const;

class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let root = x;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    let node = x;
    while (node !== root) {
      const next = this.parent.get(node)!;
      this.parent.set(node, root);
      node = next;
    }
    return root;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export interface RingFinding {
  members: string[];
  internalJobs: number;
  totalJobs: number;
  insularity: number;
}

export function findRings(edges: PaidEdge[]): RingFinding[] {
  const pairJobs = new Map<string, number>();
  const jobsByUser = new Map<string, number>();
  for (const e of edges) {
    if (e.customerId === e.workerId) continue;
    const key = pairKey(e.customerId, e.workerId);
    pairJobs.set(key, (pairJobs.get(key) ?? 0) + 1);
    jobsByUser.set(e.customerId, (jobsByUser.get(e.customerId) ?? 0) + 1);
    jobsByUser.set(e.workerId, (jobsByUser.get(e.workerId) ?? 0) + 1);
  }

  const uf = new UnionFind();
  for (const [key, n] of pairJobs) {
    if (n < RING_POLICY.closeTieJobs) continue;
    const [a, b] = key.split('|') as [string, string];
    uf.union(a, b);
  }

  const groups = new Map<string, Set<string>>();
  for (const [key, n] of pairJobs) {
    if (n < RING_POLICY.closeTieJobs) continue;
    for (const id of key.split('|')) {
      const root = uf.find(id);
      const set = groups.get(root) ?? new Set<string>();
      set.add(id);
      groups.set(root, set);
    }
  }

  const findings: RingFinding[] = [];
  for (const members of groups.values()) {
    if (members.size < RING_POLICY.minGroupSize || members.size > RING_POLICY.maxGroupSize)
      continue;
    let internal = 0;
    for (const [key, n] of pairJobs) {
      const [a, b] = key.split('|') as [string, string];
      if (members.has(a) && members.has(b)) internal += n;
    }
    // Each internal job touches two members; count jobs, not endpoints.
    let endpoints = 0;
    for (const m of members) endpoints += jobsByUser.get(m) ?? 0;
    const total = endpoints - internal;
    const insularity = total > 0 ? internal / total : 0;
    const hiresInside = new Set<string>();
    const worksInside = new Set<string>();
    for (const e of edges) {
      if (members.has(e.customerId) && members.has(e.workerId)) {
        hiresInside.add(e.customerId);
        worksInside.add(e.workerId);
      }
    }
    const swapsRoles = [...members].some((m) => hiresInside.has(m) && worksInside.has(m));
    if (
      swapsRoles &&
      internal >= RING_POLICY.minInternalJobs &&
      insularity >= RING_POLICY.minInsularity
    ) {
      findings.push({
        members: [...members].sort(),
        internalJobs: internal,
        totalJobs: total,
        insularity: Math.round(insularity * 100) / 100,
      });
    }
  }
  return findings;
}

/** Pairs where each side has hired the other: a cheap, strong collusion signal. */
export function findReciprocalPairs(edges: PaidEdge[]): [string, string][] {
  const directed = new Set(edges.map((e) => `${e.customerId}>${e.workerId}`));
  const found = new Set<string>();
  for (const e of edges) {
    if (directed.has(`${e.workerId}>${e.customerId}`)) found.add(pairKey(e.customerId, e.workerId));
  }
  return [...found].map((k) => k.split('|') as [string, string]);
}
