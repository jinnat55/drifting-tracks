import type { Print, PublicScene } from '../shared/engine';

type PT = PublicScene['trails'][number];

// Draw order: earlier visitors first, derived from crossing evidence (top is drawn last).
export const drawOrder = (scene: PublicScene): number[] => {
  const ids = scene.trails.map((t) => t.id);
  const out: number[] = [];
  const left = new Set(ids);
  while (left.size) {
    const next = [...left].find((id) => !scene.crossings.some((c) => c.top === id && left.has(c.under)));
    const pick = next ?? [...left][0];
    if (pick === undefined) break;
    out.push(pick);
    left.delete(pick);
  }
  return out;
};

const rot = (ctx: CanvasRenderingContext2D, x: number, y: number, a: number, fn: () => void) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  fn();
  ctx.restore();
};

const blob = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
};

const stampShape = (ctx: CanvasRenderingContext2D, t: PT, p: Print, s: number) => {
  const sig = t.signature;
  if (sig.shape === 'cloven') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 1.1, side * s * 0.12);
      ctx.quadraticCurveTo(-s * 0.2, side * s * 0.75, -s * 0.9, side * s * 0.45);
      ctx.quadraticCurveTo(-s * 0.7, side * s * 0.05, s * 1.1, side * s * 0.12);
      ctx.fill();
    }
  } else if (sig.shape === 'long') {
    if (p.kind === 'hind') blob(ctx, 0, 0, s * 1.2, s * 0.45);
    else blob(ctx, 0, 0, s * 0.45, s * 0.4);
  } else if (sig.shape === 'oval') {
    blob(ctx, -s * 0.2, 0, s * 0.55, s * 0.5);
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      blob(ctx, s * 0.6 * Math.cos(a), s * 0.75 * Math.sin(a), s * 0.2, s * 0.22);
    }
  } else {
    blob(ctx, -s * 0.1, 0, s * 0.5, s * 0.5);
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      blob(ctx, s * 0.62 * Math.cos(a), s * 0.7 * Math.sin(a), s * 0.2, s * 0.2);
    }
  }
  if (sig.claws) {
    ctx.fillStyle = 'rgba(30,45,70,0.85)';
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      blob(ctx, s * 0.95 * Math.cos(a), s * 1.0 * Math.sin(a), s * 0.07, s * 0.07);
    }
  }
};

const stamp = (ctx: CanvasRenderingContext2D, t: PT, p: Print, k: number, light: number) => {
  const s = (t.sizeHint * 0.5 * k) / 1.0;
  rot(ctx, p.x * k, p.y * k, p.angle, () => {
    // lit rim (snow edge catching light), then shadowed hollow
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.translate(-light * 0.9, -light * 0.9);
    stampShape(ctx, t, p, s * 1.08);
    ctx.translate(light * 0.9, light * 0.9);
    ctx.fillStyle = 'rgba(70,95,140,0.78)';
    stampShape(ctx, t, p, s);
    ctx.fillStyle = 'rgba(40,60,100,0.35)';
    ctx.translate(light * 0.5, light * 0.5);
    stampShape(ctx, t, p, s * 0.78);
  });
};

export const drawScene = (canvas: HTMLCanvasElement, scene: PublicScene, highlight: number | null) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  const k = size / scene.width;
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#eaf1fb');
  g.addColorStop(0.55, '#dbe6f5');
  g.addColorStop(1, '#c6d6ec');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // deterministic snow grain
  let h = scene.seed.length * 977;
  for (let i = 0; i < 900; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    const x = (h % 1000) / 1000;
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    const y = (h % 1000) / 1000;
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.55)' : 'rgba(150,175,215,0.25)';
    ctx.fillRect(x * size, y * size, 1.4, 1.4);
  }
  const byId = new Map(scene.trails.map((t) => [t.id, t]));
  const light = Math.max(1, k * 0.35);
  for (const id of drawOrder(scene)) {
    const t = byId.get(id);
    if (!t) continue;
    if (highlight === id) {
      ctx.fillStyle = 'rgba(255,170,60,0.18)';
      for (const p of t.prints) blob(ctx, p.x * k, p.y * k, t.sizeHint * k * 0.9, t.sizeHint * k * 0.9);
    }
    // Fresh snow smoothing: a newer trail wipes the older prints it tramples.
    for (const c of scene.crossings) {
      if (c.top !== id) continue;
      ctx.fillStyle = 'rgba(214,226,243,0.92)';
      for (const p of t.prints) {
        if (Math.hypot(p.x - c.at.x, p.y - c.at.y) < t.sizeHint * 1.6) blob(ctx, p.x * k, p.y * k, t.sizeHint * k * 0.8, t.sizeHint * k * 0.8);
      }
    }
    for (const p of t.prints) stamp(ctx, t, p, k, light);
  }
  // owl strike marks
  for (const t of scene.trails) {
    if (!t.struck) continue;
    const last = t.prints[t.prints.length - 1];
    if (!last) continue;
    const cx = (last.x + Math.cos(last.angle) * 7) * k;
    const cy = (last.y + Math.sin(last.angle) * 7) * k;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(last.angle);
    ctx.beginPath();
    ctx.ellipse(0, -3.2 * k, 1.1 * k, 4 * k, 0.35, 0, Math.PI * 2);
    ctx.ellipse(0, 3.2 * k, 1.1 * k, 4 * k, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(60,85,130,0.7)';
    blob(ctx, 0, 0, 1.2 * k, 1.2 * k);
    ctx.restore();
  }
  // trail labels
  ctx.font = `${Math.round(size * 0.04)}px system-ui, sans-serif`;
  for (const t of scene.trails) {
    const p = t.prints[0];
    if (!p) continue;
    ctx.fillStyle = 'rgba(25,40,70,0.9)';
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k - size * 0.045, size * 0.03, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String.fromCharCode(65 + t.id), p.x * k, p.y * k - size * 0.045);
  }
};
