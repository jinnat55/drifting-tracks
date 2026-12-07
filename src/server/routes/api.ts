import { Hono } from 'hono';
import { redis, reddit } from '@devvit/web/server';
import {
  ALL_SPECIES,
  answerOf,
  dailySeed,
  generateScene,
  composeVisitorScene,
  hashSeed,
  rangerTrail,
  trailCountFor,
  scoreGuess,
  toPublic,
  type Species,
  type UserTrail,
} from '../../shared/engine';
import { fooledStats, recordAccuracy, setStreakFlair, withAvatars } from '../core/social';
import type { BoardRow, ErrorResponse, GuessRequest, GuessResponse, InitResponse } from '../../shared/api';

export const api = new Hono();

const todaySeed = (): string => dailySeed(new Date());
const dayBefore = (seed: string): string => {
  const d = new Date(`${seed}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

const isSpecies = (s: unknown): s is Species => typeof s === 'string' && (ALL_SPECIES as readonly string[]).includes(s);

const topBoard = async (seed: string): Promise<BoardRow[]> => {
  const rows = await redis.zRange(`board:${seed}`, 0, 4, { by: 'rank', reverse: true });
  return withAvatars(rows.map((r) => ({ name: r.member, score: r.score })));
};

const getStreak = async (user: string): Promise<number> => {
  const v = await redis.hGet('streak', user);
  return v ? parseInt(v.split(':')[1] ?? '0', 10) : 0;
};

api.get('/init', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const seed = todaySeed();
  const scene = generateScene(seed, trailCountFor(seed));
  const key = `played:${seed}`;
  const prev = await redis.hGet(key, username);
  let played: InitResponse['played'] = null;
  if (prev) {
    const parsed: unknown = JSON.parse(prev);
    if (typeof parsed === 'object' && parsed !== null && 'score' in parsed) {
      const p = parsed as { score: number; speciesCorrect: number; orderCorrect: boolean };
      played = { ...p, answer: answerOf(scene) };
    }
  }
  return c.json<InitResponse>({
    type: 'init',
    username,
    seed,
    scene: toPublic(scene),
    options: [...ALL_SPECIES],
    played,
    streak: await getStreak(username),
    top: await topBoard(seed),
    fooled: await fooledStats(seed, scene.trails.length),
    tutorialSeen: Boolean(await redis.hGet('tutorial', username)),
  });
});

api.post('/tutorial/seen', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  if (username !== 'anonymous') await redis.hSet('tutorial', { [username]: '1' });
  return c.json({ ok: true });
});

api.post('/guess', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  if (username === 'anonymous') {
    return c.json<ErrorResponse>({ status: 'error', message: 'Log in to play' }, 401);
  }
  const body = await c.req.json<GuessRequest>();
  const seed = todaySeed();
  const scene = generateScene(seed, trailCountFor(seed));
  const n = scene.trails.length;
  const validSpecies = Array.isArray(body.species) && body.species.length === n && body.species.every(isSpecies);
  const validOrder =
    Array.isArray(body.order) &&
    body.order.length === n &&
    new Set(body.order).size === n &&
    body.order.every((v) => Number.isInteger(v) && v >= 0 && v < n);
  if (!validSpecies || !validOrder) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid guess' }, 400);
  }
  // One scored attempt per player per day: atomic claim.
  const claim = await redis.incrBy(`claim:${seed}:${username}`, 1);
  if (claim > 1) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Already played today' }, 409);
  }
  const res = scoreGuess(scene, body);
  await redis.hSet(`played:${seed}`, {
    [username]: JSON.stringify({ score: res.score, speciesCorrect: res.speciesCorrect, orderCorrect: res.orderCorrect }),
  });
  await redis.zAdd(`board:${seed}`, { member: username, score: res.score });
  // Streak: consecutive days with a played scene.
  const prevRaw = await redis.hGet('streak', username);
  const [lastDay, lastCount] = prevRaw ? prevRaw.split(':') : ['', '0'];
  const streak = lastDay === dayBefore(seed) ? parseInt(lastCount ?? '0', 10) + 1 : 1;
  await redis.hSet('streak', { [username]: `${seed}:${streak}` });
  await recordAccuracy(seed, answerOf(scene), body.species);
  const flair = await setStreakFlair(username, streak);
  const rankRaw = await redis.zRank(`board:${seed}`, username);
  const total = await redis.zCard(`board:${seed}`);
  const rank = rankRaw === undefined ? null : total - rankRaw;
  return c.json<GuessResponse>({
    type: 'guess',
    ...res,
    answer: answerOf(scene),
    streak,
    rank,
    top: await topBoard(seed),
    fooled: await fooledStats(seed, n),
    flair,
  });
});


// ---------- Part B: visitor trails ----------
type Stored = { id: string; author: string; trail: UserTrail; day: string };

const parseTrail = (raw: unknown): UserTrail | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as { species?: unknown; points?: unknown };
  if (!isSpecies(r.species) || !Array.isArray(r.points)) return null;
  const pts = r.points.map((p: unknown) => {
    const q = p as { x?: unknown; y?: unknown };
    return { x: Number(q.x), y: Number(q.y) };
  });
  return { species: r.species, points: pts };
};

api.post('/trail/validate', async (c) => {
  const trail = parseTrail(await c.req.json());
  if (!trail) return c.json({ ok: false, reason: 'Invalid trail' }, 400);
  const res = composeVisitorScene('preview', trail);
  return c.json(res.ok ? { ok: true, scene: toPublic(res.scene) } : res);
});

api.post('/trail/submit', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  if (username === 'anonymous') return c.json<ErrorResponse>({ status: 'error', message: 'Log in to play' }, 401);
  const trail = parseTrail(await c.req.json());
  if (!trail) return c.json<ErrorResponse>({ status: 'error', message: 'Invalid trail' }, 400);
  const day = todaySeed();
  const id = `${day}:${username}`;
  const claim = await redis.incrBy(`submit:${id}`, 1);
  if (claim > 1) return c.json<ErrorResponse>({ status: 'error', message: 'You already left a trail today' }, 409);
  const check = composeVisitorScene(`ugc:${id}`, trail);
  if (!check.ok) {
    await redis.incrBy(`submit:${id}`, -1);
    return c.json({ ok: false, reason: check.reason }, 422);
  }
  const rec: Stored = { id, author: username, trail, day };
  await redis.hSet(`ugc:${day}`, { [username]: JSON.stringify(rec) });
  return c.json({ ok: true, appearsOn: 'tomorrow' });
});

const visitorFor = async (day: string): Promise<Stored | null> => {
  const all = await redis.hGetAll(`ugc:${dayBefore(day)}`);
  const names = Object.keys(all).sort();
  if (names.length === 0) {
    const r = rangerTrail(day);
    return { id: r.id, author: 'the trail ranger', trail: r.trail, day };
  }
  const pick = names[hashSeed(day) % names.length] as string;
  const raw = all[pick];
  if (!raw) return null;
  return JSON.parse(raw) as Stored;
};

api.get('/visitor', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const day = todaySeed();
  const v = await visitorFor(day);
  if (!v) return c.json({ available: false });
  const comp = composeVisitorScene(`ugc:${v.id}`, v.trail);
  if (!comp.ok) return c.json({ available: false });
  const prev = await redis.hGet(`vplayed:${day}`, username);
  const votes = await redis.hGetAll(`vvotes:${v.id}`);
  const tally = Object.values(votes).reduce(
    (a, x) => ({ clear: a.clear + (x === 'clear' ? 1 : 0), murky: a.murky + (x === 'murky' ? 1 : 0) }),
    { clear: 0, murky: 0 }
  );
  return c.json({
    available: true,
    author: prev ? v.author : null,
    scene: toPublic(comp.scene),
    options: [...ALL_SPECIES],
    played: prev ? (JSON.parse(prev) as object) : null,
    answer: prev ? answerOf(comp.scene) : null,
    tally: prev ? tally : null,
  });
});

api.post('/visitor/guess', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  if (username === 'anonymous') return c.json<ErrorResponse>({ status: 'error', message: 'Log in to play' }, 401);
  const body = await c.req.json<GuessRequest>();
  const day = todaySeed();
  const v = await visitorFor(day);
  if (!v) return c.json<ErrorResponse>({ status: 'error', message: 'No visitor today' }, 404);
  const comp = composeVisitorScene(`ugc:${v.id}`, v.trail);
  if (!comp.ok) return c.json<ErrorResponse>({ status: 'error', message: 'Visitor unavailable' }, 404);
  const n = 3;
  const okSp = Array.isArray(body.species) && body.species.length === n && body.species.every(isSpecies);
  const okOr =
    Array.isArray(body.order) && body.order.length === n && new Set(body.order).size === n && body.order.every((x) => Number.isInteger(x) && x >= 0 && x < n);
  if (!okSp || !okOr) return c.json<ErrorResponse>({ status: 'error', message: 'Invalid guess' }, 400);
  const claim = await redis.incrBy(`vclaim:${day}:${username}`, 1);
  if (claim > 1) return c.json<ErrorResponse>({ status: 'error', message: 'Already played' }, 409);
  const res = scoreGuess(comp.scene, body);
  await redis.hSet(`vplayed:${day}`, { [username]: JSON.stringify(res) });
  await redis.hIncrBy('authorstats', `${v.author}:solvers`, 1);
  if (res.score === 100 * n + 200) await redis.hIncrBy('authorstats', `${v.author}:perfect`, 1);
  return c.json({ ...res, answer: answerOf(comp.scene), author: v.author });
});

api.post('/visitor/rate', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  if (username === 'anonymous') return c.json<ErrorResponse>({ status: 'error', message: 'Log in to play' }, 401);
  const { vote } = await c.req.json<{ vote: string }>();
  if (vote !== 'clear' && vote !== 'murky') return c.json<ErrorResponse>({ status: 'error', message: 'Invalid vote' }, 400);
  const day = todaySeed();
  const v = await visitorFor(day);
  if (!v) return c.json<ErrorResponse>({ status: 'error', message: 'No visitor today' }, 404);
  if (!(await redis.hGet(`vplayed:${day}`, username))) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Solve it before rating' }, 403);
  }
  await redis.hSet(`vvotes:${v.id}`, { [username]: vote });
  return c.json({ ok: true });
});

api.get('/me', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const [solvers, perfect] = await Promise.all([
    redis.hGet('authorstats', `${username}:solvers`),
    redis.hGet('authorstats', `${username}:perfect`),
  ]);
  const submitted = Number((await redis.get(`submit:${todaySeed()}:${username}`)) ?? 0) > 0;
  return c.json({ username, solvers: Number(solvers ?? 0), perfect: Number(perfect ?? 0), submittedToday: submitted });
});
