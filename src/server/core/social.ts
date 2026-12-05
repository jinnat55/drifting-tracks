import { context, reddit, redis } from '@devvit/web/server';
import type { Answer, Species } from '../../shared/engine';
import type { BoardRow, Fooled } from '../../shared/api';

// Streak tiers shown as user flair.
export const flairFor = (streak: number): string => {
  if (streak >= 30) return `Warden - ${streak}-day streak`;
  if (streak >= 7) return `Ranger - ${streak}-day streak`;
  return `Tracker - ${streak}-day streak`;
};

// Best effort: the app may lack flair permission in a given subreddit, which must never break a game.
export const setStreakFlair = async (username: string, streak: number): Promise<string | null> => {
  try {
    const text = flairFor(streak);
    await reddit.setUserFlair({ subredditName: context.subredditName, username, text });
    return text;
  } catch {
    return null;
  }
};

const avatarOf = async (name: string): Promise<string | null> => {
  try {
    const cached = await redis.hGet('avatar', name);
    if (cached !== undefined) return cached === '' ? null : cached;
    const url = await reddit.getSnoovatarUrl(name);
    await redis.hSet('avatar', { [name]: url ?? '' });
    return url ?? null;
  } catch {
    return null;
  }
};

export const withAvatars = async (rows: { name: string; score: number }[]): Promise<BoardRow[]> =>
  Promise.all(rows.map(async (r) => ({ ...r, avatar: await avatarOf(r.name) })));

// Community accuracy: how many readers named each trail's animal wrong.
export const recordAccuracy = async (seed: string, key: Answer, guess: Species[]): Promise<void> => {
  const k = `acc:${seed}`;
  await redis.hIncrBy(k, 'readers', 1);
  for (let i = 0; i < key.species.length; i++) {
    if (guess[i] !== key.species[i]) await redis.hIncrBy(k, `wrong:${i}`, 1);
  }
};

export const fooledStats = async (seed: string, n: number): Promise<Fooled | null> => {
  const all = await redis.hGetAll(`acc:${seed}`);
  const readers = Number(all['readers'] ?? 0);
  if (readers < 2) return null;
  const wrong: number[] = [];
  for (let i = 0; i < n; i++) wrong.push(Math.round((Number(all[`wrong:${i}`] ?? 0) / readers) * 100));
  return { readers, wrong };
};
