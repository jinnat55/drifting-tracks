import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { generateScene, toPublic, answerOf } from '../src/shared/engine.ts';
import { drawScene, revealDuration } from '../src/client/render.ts';
const sc = generateScene('2026-12-11');
const pub = toPublic(sc);
const order = answerOf(sc).order;
const total = revealDuration(pub, order);
const sheet = createCanvas(1500, 500);
const g = sheet.getContext('2d');
[0.25, 0.6, 1.1].forEach((f, i) => {
  const c = createCanvas(500, 500);
  const r = drawScene(c as unknown as HTMLCanvasElement, pub, null, { order, t: total * f });
  g.drawImage(c, i * 500, 0);
  console.log(f, r);
});
writeFileSync('/tmp/reveal.png', sheet.toBuffer('image/png'));
