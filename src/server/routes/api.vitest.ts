import { describe, expect, it, vi } from 'vitest';

const store = new Map<string, Map<string, string>>();
const strs = new Map<string, number>();
const zs = new Map<string, Map<string, number>>();
let user = 'alice';
const flairs: string[] = [];
const h = (k: string) => {
  if (!store.has(k)) store.set(k, new Map());
  return store.get(k) as Map<string, string>;
};
vi.mock('@devvit/web/server', () => ({
  context: { subredditName: 'testsub' },
  reddit: {
    getCurrentUsername: async () => user,
    setUserFlair: async (o: { text: string }) => {
      flairs.push(o.text);
    },
    getSnoovatarUrl: async () => undefined,
  },
  redis: {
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
  },
}));

const { api } = await import('./api');
const call = (path: string, body?: unknown) =>
  api.request(path, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const SP = ['fox', 'cat', 'deer', 'hare', 'mouse'];
const trailsToday = async (): Promise<number> => ((await (await call('/init')).json()) as { scene: { trails: unknown[] } }).scene.trails.length;
const inOrder = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

describe('api', () => {
  it('init hides the answer', async () => {
    const j = (await (await call('/init')).json()) as { scene: unknown; played: unknown };
    expect(JSON.stringify(j.scene)).not.toMatch(/"fox"|"deer"|"hare"|"cat"|"mouse"/);
    expect(j.played).toBeNull();
  });
  it('one scored attempt per day and anonymous blocked', async () => {
    const n = await trailsToday();
    const body = { species: SP.slice(0, n), order: inOrder(n) };
    expect((await call('/guess', body)).status).toBe(200);
    expect((await call('/guess', body)).status).toBe(409);
    user = 'anonymous';
    expect((await call('/guess', body)).status).toBe(401);
    user = 'alice';
  });
  it('rejects malformed guesses', async () => {
    user = 'bob';
    expect((await call('/guess', { species: ['x'], order: [0] })).status).toBe(400);
    const n = await trailsToday();
    expect((await call('/guess', { species: SP.slice(0, n), order: Array(n).fill(0) })).status).toBe(400);
  });
  it('trail validate/submit: one per day, unreadable trails rejected without using the slot', async () => {
    user = 'carol';
    const bad = { species: 'cat', points: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 60, y: 2 }] };
    expect((await call('/trail/submit', bad)).status).toBe(422);
    const good = { species: 'fox', points: [{ x: 5, y: 20 }, { x: 50, y: 50 }, { x: 95, y: 80 }] };
    const v = (await (await call('/trail/validate', good)).json()) as { ok: boolean };
    if (v.ok) {
      expect((await call('/trail/submit', good)).status).toBe(200);
      expect((await call('/trail/submit', good)).status).toBe(409);
    }
  });
  it('community stats and streak flair appear once two readers have played', async () => {
    user = 'dave';
    const n = await trailsToday();
    const r1 = (await (await call('/guess', { species: SP.slice(0, n), order: inOrder(n) })).json()) as { fooled: unknown; flair: string | null };
    expect(r1.flair).toBe('Tracker - 1-day streak');
    expect(flairs).toContain('Tracker - 1-day streak');
    user = 'erin';
    const r2 = (await (await call('/guess', { species: Array(n).fill('mouse'), order: inOrder(n).reverse() })).json()) as {
      fooled: { readers: number; wrong: number[] } | null;
    };
    expect(r2.fooled).not.toBeNull();
    expect((r2.fooled as { readers: number }).readers).toBeGreaterThanOrEqual(2);
    for (const w of (r2.fooled as { wrong: number[] }).wrong) {
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(100);
    }
    user = 'alice';
  });
});
