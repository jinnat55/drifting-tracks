// Local stand-in for @devvit/web/server used only by the demo harness (in-memory Redis).
const hashes = new Map<string, Map<string, string>>();
const strs = new Map<string, number>();
const zs = new Map<string, Map<string, number>>();
const h = (k: string) => {
  if (!hashes.has(k)) hashes.set(k, new Map());
  return hashes.get(k) as Map<string, string>;
};
export const demoUser = { name: 'jinnat55' };
export const context = { subredditName: 'drifting_tracks_test' };
export const reddit = {
  getCurrentUsername: async () => demoUser.name,
  submitCustomPost: async () => ({ id: 't3_demo' }),
  setUserFlair: async () => undefined,
  getSnoovatarUrl: async () => undefined,
};
export const redis = {
  get: async (k: string) => (strs.has(k) ? String(strs.get(k)) : undefined),
  incrBy: async (k: string, n: number) => {
    strs.set(k, (strs.get(k) ?? 0) + n);
    return strs.get(k) as number;
  },
  hGet: async (k: string, f: string) => h(k).get(f),
  hSet: async (k: string, o: Record<string, string>) => {
    for (const [f, v] of Object.entries(o)) h(k).set(f, v);
  },
  hGetAll: async (k: string) => Object.fromEntries(h(k)),
  hIncrBy: async (k: string, f: string, n: number) => {
    const v = Number(h(k).get(f) ?? 0) + n;
    h(k).set(f, String(v));
    return v;
  },
  zAdd: async (k: string, e: { member: string; score: number }) => {
    if (!zs.has(k)) zs.set(k, new Map());
    (zs.get(k) as Map<string, number>).set(e.member, e.score);
  },
  zRange: async (k: string) =>
    [...(zs.get(k) ?? new Map<string, number>()).entries()].map(([member, score]) => ({ member, score })).sort((a, b) => b.score - a.score),
  zRank: async (k: string, m: string) => {
    const arr = [...(zs.get(k) ?? new Map<string, number>()).entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
    const i = arr.indexOf(m);
    return i < 0 ? undefined : i;
  },
  zCard: async (k: string) => (zs.get(k) ?? new Map()).size,
};
