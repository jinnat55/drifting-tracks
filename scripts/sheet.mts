import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { generateScene, toPublic } from '../src/shared/engine.ts';
import { drawScene } from '../src/client/render.ts';
const seeds = ['2026-12-05','2026-12-09','2026-12-11','2026-12-14'];
const sheet = createCanvas(1200, 1200);
const g = sheet.getContext('2d');
seeds.forEach((sd, i) => {
  const c = createCanvas(600, 600);
  const sc = generateScene(sd);
  drawScene(c as unknown as HTMLCanvasElement, toPublic(sc), null);
  g.drawImage(c, (i % 2) * 600, Math.floor(i / 2) * 600);
  console.log(sd, sc.trails.map(t => t.species).join(','));
});
writeFileSync('/tmp/sheet.png', sheet.toBuffer('image/png'));
