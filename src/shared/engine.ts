// Drifting Tracks core engine: seeded scene generation + uniqueness solver.
// Runs on the server (answer key stays private) and in tests. Pure, deterministic.

export type Species = 'fox' | 'cat' | 'deer' | 'hare' | 'mouse';

export const ALL_SPECIES: readonly Species[] = ['fox', 'cat', 'deer', 'hare', 'mouse'];

export type Pt = { x: number; y: number };

// Print signature: what the player can actually see. Distinct per species so a
// scene is identifiable from drawn evidence alone (checked by the solver).
export type Signature = {
  toes: 2 | 4;
  claws: boolean; // canids show claw marks; cats do not (retractable)
  gait: 'direct' | 'bound' | 'walk';
  shape: 'oval' | 'round' | 'cloven' | 'long';
};

export const SIGNATURE: Record<Species, Signature> = {
  fox: { toes: 4, claws: true, gait: 'direct', shape: 'oval' },
  cat: { toes: 4, claws: false, gait: 'direct', shape: 'round' },
  deer: { toes: 2, claws: false, gait: 'walk', shape: 'cloven' },
  hare: { toes: 4, claws: false, gait: 'bound', shape: 'long' },
  mouse: { toes: 4, claws: false, gait: 'bound', shape: 'round' },
};

// Hare and mouse share gait; they differ by print size (hare far larger).
export const PRINT_SIZE: Record<Species, number> = {
  fox: 6,
  cat: 4.6,
  deer: 7,
  hare: 5.6,
  mouse: 2.3,
};

export type Print = {
  x: number;
  y: number;
  angle: number; // direction of travel in radians (pointed end of deer print / hind prints of hare lead)
  kind: 'single' | 'hind' | 'front';
};

export type Trail = {
  id: number;
  species: Species;
  path: Pt[]; // polyline the animal followed
  prints: Print[];
  rank: number; // 0 = earliest visitor
  struck: boolean; // trail ends at an owl strike (mouse only)
};

export type Crossing = { a: number; b: number; at: Pt };

export type Scene = {
  seed: string;
  width: number;
  height: number;
  trails: Trail[];
  crossings: Crossing[];
};

export type PublicScene = {
  seed: string;
  width: number;
  height: number;
  trails: {
    id: number;
    species?: never;
    prints: Print[];
    sizeHint: number;
    signature: Signature;
    struck: boolean;
  }[];
  // Crossings are visible evidence: which print overlays which. `top` lies on top.
  crossings: { top: number; under: number; at: Pt }[];
};

export type Answer = { species: Species[]; order: number[] }; // order = trail ids earliest first

// ---------- seeded RNG ----------
export const hashSeed = (s: string): number => {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
};

export const makeRng = (seed: string) => {
  let a = hashSeed(seed);
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)] as T,
    shuffle: <T>(arr: readonly T[]): T[] => {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = out[i] as T;
        out[i] = out[j] as T;
        out[j] = tmp;
      }
      return out;
    },
  };
};

// ---------- geometry ----------
const segIntersect = (p: Pt, p2: Pt, q: Pt, q2: Pt): Pt | null => {
  const r = { x: p2.x - p.x, y: p2.y - p.y };
  const s = { x: q2.x - q.x, y: q2.y - q.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * s.y - (q.y - p.y) * s.x) / den;
  const u = ((q.x - p.x) * r.y - (q.y - p.y) * r.x) / den;
  if (t < 0.02 || t > 0.98 || u < 0.02 || u > 0.98) return null;
  return { x: p.x + t * r.x, y: p.y + t * r.y };
};

const pathCrossings = (A: Pt[], B: Pt[]): Pt[] => {
  const pts: Pt[] = [];
  for (let i = 0; i < A.length - 1; i++) {
    for (let j = 0; j < B.length - 1; j++) {
      const hit = segIntersect(A[i] as Pt, A[i + 1] as Pt, B[j] as Pt, B[j + 1] as Pt);
      if (hit) pts.push(hit);
    }
  }
  return pts;
};

const pathLength = (p: Pt[]): number => {
  let L = 0;
  for (let i = 0; i < p.length - 1; i++) {
    L += Math.hypot((p[i + 1] as Pt).x - (p[i] as Pt).x, (p[i + 1] as Pt).y - (p[i] as Pt).y);
  }
  return L;
};

// Walk along the polyline emitting prints according to the species gait.
const layPrints = (species: Species, path: Pt[], struck: boolean): Print[] => {
  const gait = SIGNATURE[species].gait;
  const stride = species === 'mouse' ? 3.2 : species === 'hare' ? 12 : species === 'deer' ? 9 : species === 'fox' ? 6.5 : 4.8;
  const total = pathLength(path);
  const out: Print[] = [];
  const at = (d: number): { p: Pt; ang: number } => {
    let rem = d;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i] as Pt;
      const b = path[i + 1] as Pt;
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (rem <= L || i === path.length - 2) {
        const t = Math.min(1, rem / L);
        return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, ang: Math.atan2(b.y - a.y, b.x - a.x) };
      }
      rem -= L;
    }
    return { p: path[0] as Pt, ang: 0 };
  };
  const end = struck ? total * 0.82 : total;
  if (gait === 'bound') {
    // hind pair lands AHEAD of front pair; hind side by side, front staggered
    for (let d = stride * 0.5; d < end; d += stride) {
      const { p, ang } = at(d);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const w = species === 'hare' ? 2.4 : 0.7;
      const gap = species === 'hare' ? 4 : 1.2;
      out.push({ x: p.x + nx * w, y: p.y + ny * w, angle: ang, kind: 'hind' });
      out.push({ x: p.x - nx * w, y: p.y - ny * w, angle: ang, kind: 'hind' });
      const fx = Math.cos(ang) * gap;
      const fy = Math.sin(ang) * gap;
      out.push({ x: p.x - fx + nx * w * 0.4, y: p.y - fy + ny * w * 0.4, angle: ang, kind: 'front' });
      out.push({ x: p.x - fx * 1.7 - nx * w * 0.4, y: p.y - fy * 1.7 - ny * w * 0.4, angle: ang, kind: 'front' });
    }
  } else {
    // direct register (fox, cat) or walk (deer): alternating single line of prints
    let side = 1;
    for (let d = stride * 0.5; d < end; d += stride) {
      const { p, ang } = at(d);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const off = gait === 'walk' ? 1.6 * side : 0.35 * side;
      out.push({ x: p.x + nx * off, y: p.y + ny * off, angle: ang, kind: 'single' });
      side = -side;
    }
  }
  return out;
};

// ---------- solver ----------
// Counts total orders of trails consistent with crossing evidence.
export const countOrders = (n: number, edges: { top: number; under: number }[], cap = 2): number => {
  // edge: under was made before top. Count linear extensions by DP over subsets (n <= 6).
  const mustBefore: number[] = new Array<number>(n).fill(0);
  for (const e of edges) mustBefore[e.top] = (mustBefore[e.top] as number) | (1 << e.under);
  const memo = new Map<number, number>();
  const full = (1 << n) - 1;
  const go = (mask: number): number => {
    if (mask === full) return 1;
    const m = memo.get(mask);
    if (m !== undefined) return m;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) continue;
      if (((mustBefore[i] as number) & ~mask) !== 0) continue;
      sum += go(mask | (1 << i));
      if (sum >= cap) break;
    }
    const r = Math.min(sum, cap);
    memo.set(mask, r);
    return r;
  };
  return go(0);
};

export const signaturesDistinct = (species: Species[]): boolean => {
  const seen = new Set<string>();
  for (const s of species) {
    const sig = SIGNATURE[s];
    const key = `${sig.toes}|${sig.claws}|${sig.gait}|${sig.shape}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
};

export type SolveResult = { unique: boolean; orders: number; speciesDistinct: boolean };

export const solveScene = (scene: Scene): SolveResult => {
  const edges = scene.crossings.map((c) => ({ top: c.a, under: c.b }));
  const orders = countOrders(scene.trails.length, edges);
  const speciesDistinct = signaturesDistinct(scene.trails.map((t) => t.species));
  return { unique: orders === 1 && speciesDistinct, orders, speciesDistinct };
};

// ---------- generator ----------
const W = 100;
const H = 100;

const randomPath = (rng: ReturnType<typeof makeRng>, species: Species): Pt[] => {
  const horizontal = rng.next() < 0.5;
  const a = rng.int(10, 90);
  const b = rng.int(10, 90);
  const bend = rng.int(25, 75);
  const mid = rng.int(30, 70);
  const pts: Pt[] = horizontal
    ? [
        { x: 2, y: a },
        { x: mid, y: bend },
        { x: 98, y: b },
      ]
    : [
        { x: a, y: 2 },
        { x: bend, y: mid },
        { x: b, y: 98 },
      ];
  const flip = rng.next() < 0.5;
  const out = flip ? pts.reverse() : pts;
  // Mouse trails are short.
  return species === 'mouse' ? out.map((p, i) => (i === 1 ? p : { x: p.x * 0.6 + 20, y: p.y * 0.6 + 20 })) : out;
};

export const generateScene = (seed: string, trailCount = 3): Scene => {
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = makeRng(`${seed}#${attempt}`);
    const species = rng.shuffle(ALL_SPECIES).slice(0, trailCount);
    const order = rng.shuffle(species.map((_, i) => i)); // order[k] = trail index of k-th visitor
    const rankOf: number[] = new Array<number>(trailCount).fill(0);
    order.forEach((trailIdx, rank) => {
      rankOf[trailIdx] = rank;
    });
    const withStrike = species.indexOf('mouse');
    const trails: Trail[] = species.map((sp, i) => {
      const struck = sp === 'mouse' && rng.next() < 0.6;
      const path = randomPath(rng, sp);
      return { id: i, species: sp, path, prints: layPrints(sp, path, struck), rank: rankOf[i] as number, struck };
    });
    void withStrike;
    const crossings: Crossing[] = [];
    for (let i = 0; i < trails.length; i++) {
      for (let j = i + 1; j < trails.length; j++) {
        const hits = pathCrossings((trails[i] as Trail).path, (trails[j] as Trail).path);
        const hit = hits[0];
        if (!hit) continue;
        const ti = trails[i] as Trail;
        const tj = trails[j] as Trail;
        // later trail (higher rank) is on top
        crossings.push(ti.rank > tj.rank ? { a: ti.id, b: tj.id, at: hit } : { a: tj.id, b: ti.id, at: hit });
      }
    }
    const scene: Scene = { seed, width: W, height: H, trails, crossings };
    if (solveScene(scene).unique) return scene;
  }
  throw new Error(`could not generate a unique scene for seed ${seed}`);
};

export const toPublic = (scene: Scene): PublicScene => ({
  seed: scene.seed,
  width: scene.width,
  height: scene.height,
  trails: scene.trails.map((t) => ({
    id: t.id,
    prints: t.prints,
    sizeHint: PRINT_SIZE[t.species],
    signature: SIGNATURE[t.species],
    struck: t.struck,
  })),
  crossings: scene.crossings.map((c) => ({ top: c.a, under: c.b, at: c.at })),
});

export const answerOf = (scene: Scene): Answer => ({
  species: scene.trails.map((t) => t.species),
  order: [...scene.trails].sort((a, b) => a.rank - b.rank).map((t) => t.id),
});

export const scoreGuess = (scene: Scene, guess: Answer): { speciesCorrect: number; orderCorrect: boolean; score: number } => {
  const key = answerOf(scene);
  let speciesCorrect = 0;
  key.species.forEach((s, i) => {
    if (guess.species[i] === s) speciesCorrect++;
  });
  const orderCorrect = key.order.length === guess.order.length && key.order.every((v, i) => guess.order[i] === v);
  const score = speciesCorrect * 100 + (orderCorrect ? 200 : 0);
  return { speciesCorrect, orderCorrect, score };
};

export const dailySeed = (d: Date): string => d.toISOString().slice(0, 10);

// ---------- Part B: player-made trails ("visitors") ----------
export type UserTrail = { species: Species; points: Pt[] };

export type ComposeResult =
  | { ok: true; scene: Scene; userTrailId: number }
  | { ok: false; reason: string };

const inBounds = (p: Pt): boolean =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100;

export const checkUserTrail = (t: UserTrail): string | null => {
  if (!(ALL_SPECIES as readonly string[]).includes(t.species)) return 'Pick an animal.';
  if (!Array.isArray(t.points) || t.points.length < 3 || t.points.length > 5) return 'Place 3 to 5 points.';
  if (!t.points.every(inBounds)) return 'Keep the trail inside the field.';
  if (pathLength(t.points) < (t.species === 'mouse' ? 18 : 40)) return 'Trail is too short to read.';
  return null;
};

// Adds the player's trail to two generated trails. The trail's place in time is
// chosen by the solver: the first placement that makes the scene uniquely solvable.
export const composeVisitorScene = (seed: string, user: UserTrail): ComposeResult => {
  const bad = checkUserTrail(user);
  if (bad) return { ok: false, reason: bad };
  const base = generateScene(`${seed}:base`, 2).trails.filter((t) => t.species !== user.species);
  if (base.length < 2) {
    const extra = generateScene(`${seed}:alt`, 3).trails.filter((t) => t.species !== user.species);
    base.splice(0, base.length, ...extra.slice(0, 2));
  }
  for (let rank = 0; rank < 3; rank++) {
    const baseRanked = base.slice(0, 2).map((t, i) => ({ ...t, id: i, rank: i < rank ? i : i + 1 }));
    const struck = user.species === 'mouse';
    const mine: Trail = {
      id: 2,
      species: user.species,
      path: user.points,
      prints: layPrints(user.species, user.points, struck && rank === 2),
      rank,
      struck: struck && rank === 2,
    };
    const trails = [...baseRanked, mine];
    const crossings: Crossing[] = [];
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const hit = pathCrossings((trails[i] as Trail).path, (trails[j] as Trail).path)[0];
        if (!hit) continue;
        const ti = trails[i] as Trail;
        const tj = trails[j] as Trail;
        crossings.push(ti.rank > tj.rank ? { a: ti.id, b: tj.id, at: hit } : { a: tj.id, b: ti.id, at: hit });
      }
    }
    const scene: Scene = { seed, width: 100, height: 100, trails, crossings };
    if (solveScene(scene).unique) return { ok: true, scene, userTrailId: 2 };
  }
  return { ok: false, reason: 'Make the trail cross another one so the order can be read.' };
};

// A house trail used when no player left one yesterday, so the Visitor tab is never empty.
// Deterministic per day; always passes the same solver gate as player trails.
export const rangerTrail = (day: string): { id: string; trail: UserTrail } => {
  for (let salt = 0; salt < 400; salt++) {
    const rng = makeRng(`ranger:${day}:${salt}`);
    const species = ALL_SPECIES[Math.floor(rng.next() * ALL_SPECIES.length)] as Species;
    const pts: Pt[] = [
      { x: 8 + rng.next() * 20, y: 10 + rng.next() * 80 },
      { x: 40 + rng.next() * 20, y: 20 + rng.next() * 60 },
      { x: 72 + rng.next() * 20, y: 10 + rng.next() * 80 },
    ];
    const trail: UserTrail = { species, points: pts };
    const id = `ranger:${day}:${salt}`;
    if (composeVisitorScene(`ugc:${id}`, trail).ok) return { id, trail };
  }
  throw new Error('no ranger trail');
};

// Weekday difficulty ramp: Monday is gentle (2 trails), midweek 3, the weekend 4.
export const trailCountFor = (seed: string): number => {
  const d = new Date(`${seed.slice(0, 10)}T00:00:00Z`).getUTCDay();
  if (Number.isNaN(d)) return 3;
  if (d === 1) return 2;
  if (d === 0 || d === 6) return 4;
  return 3;
};
