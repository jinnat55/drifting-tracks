import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateScene, solveScene, toPublic, answerOf, scoreGuess, countOrders, dailySeed, makeRng, rangerTrail, trailCountFor } from './engine.ts';

test('same seed gives identical scene', () => {
  assert.deepEqual(generateScene('2026-12-05'), generateScene('2026-12-05'));
});

test('200 daily seeds all produce uniquely solvable scenes', () => {
  for (let i = 0; i < 200; i++) {
    const seed = `day-${i}`;
    const s = generateScene(seed);
    const r = solveScene(s);
    assert.equal(r.orders, 1, seed);
    assert.ok(r.speciesDistinct, seed);
  }
});

test('public scene leaks no species or rank', () => {
  const pub = JSON.stringify(toPublic(generateScene('leak-check')));
  for (const sp of ['fox', 'cat', 'deer', 'hare', 'mouse']) assert.ok(!pub.includes(`"${sp}"`), sp);
  assert.ok(!pub.includes('rank'));
});

test('crossing evidence agrees with the answer key order', () => {
  const s = generateScene('order-check');
  const key = answerOf(s).order;
  for (const c of s.crossings) assert.ok(key.indexOf(c.a) > key.indexOf(c.b));
});

test('scoring: perfect guess and wrong guess', () => {
  const s = generateScene('score-check');
  assert.equal(scoreGuess(s, answerOf(s)).score, 100 * s.trails.length + 200);
  assert.equal(scoreGuess(s, { species: [], order: [] }).score, 0);
});

test('countOrders detects ambiguity', () => {
  assert.equal(countOrders(3, [{ top: 1, under: 0 }]), 2);
  assert.equal(countOrders(3, [{ top: 1, under: 0 }, { top: 2, under: 1 }]), 1);
});

test('hare hind prints lead front prints along travel direction', () => {
  const s = generateScene('hare-check', 3);
  const t = s.trails.find((x) => x.species === 'hare');
  if (!t) return;
  const hind = t.prints.find((p) => p.kind === 'hind');
  const front = t.prints.find((p) => p.kind === 'front');
  assert.ok(hind && front);
  const dx = hind.x - front.x;
  const dy = hind.y - front.y;
  assert.ok(dx * Math.cos(hind.angle) + dy * Math.sin(hind.angle) > 0);
});

test('dailySeed is UTC date and rng is stable', () => {
  assert.equal(dailySeed(new Date('2026-12-05T23:59:00Z')), '2026-12-05');
  assert.equal(makeRng('a').next(), makeRng('a').next());
});

import { composeVisitorScene, checkUserTrail } from './engine.ts';

test('visitor trail: rejects bad input, accepts crossing trail with unique answer', () => {
  assert.ok(checkUserTrail({ species: 'fox', points: [{ x: 1, y: 1 }] }));
  let accepted = 0;
  for (let i = 0; i < 40; i++) {
    const r = composeVisitorScene(`v-${i}`, {
      species: 'fox',
      points: [{ x: 5, y: 20 + (i % 5) * 12 }, { x: 50, y: 50 }, { x: 95, y: 80 - (i % 7) * 6 }],
    });
    if (r.ok) {
      accepted++;
      assert.equal(solveScene(r.scene).orders, 1);
    }
  }
  assert.ok(accepted > 10, `accepted ${accepted}`);
});

test('visitor trail that crosses nothing is rejected', () => {
  const r = composeVisitorScene('v-none', { species: 'cat', points: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 60, y: 2 }] });
  assert.equal(r.ok, false);
});

test('ranger trail is solvable for many days', () => {
  for (let d = 1; d <= 60; d++) {
    const day = `2026-12-${String(d).padStart(2, '0')}`;
    const r = rangerTrail(day);
    assert.equal(composeVisitorScene(`ugc:${r.id}`, r.trail).ok, true);
  }
});

test('weekday ramp gives 2, 3 or 4 trails and every size stays uniquely solvable', () => {
  assert.equal(trailCountFor('2026-12-14'), 2); // Monday
  assert.equal(trailCountFor('2026-12-16'), 3); // Wednesday
  assert.equal(trailCountFor('2026-12-13'), 4); // Sunday
  for (let d = 1; d <= 28; d++) {
    const seed = `2026-12-${String(d).padStart(2, '0')}`;
    const n = trailCountFor(seed);
    const sc = generateScene(seed, n);
    assert.equal(sc.trails.length, n);
    assert.equal(solveScene(sc).unique, true);
  }
});
