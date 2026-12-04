import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { generateScene, toPublic } from '../src/shared/engine.ts';
import { drawScene } from '../src/client/render.ts';
const c = createCanvas(700, 700);
drawScene(c as unknown as HTMLCanvasElement, toPublic(generateScene('2026-12-05')), null);
writeFileSync('/tmp/scene1.png', c.toBuffer('image/png'));
