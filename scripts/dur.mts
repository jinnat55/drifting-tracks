import { generateScene, toPublic, answerOf } from '../src/shared/engine.ts';
import { revealDuration } from '../src/client/render.ts';
let max=0, sum=0;
for (let d=1; d<=30; d++) { const sc=generateScene(`2026-12-${String(d).padStart(2,'0')}`); const t=revealDuration(toPublic(sc), answerOf(sc).order); max=Math.max(max,t); sum+=t; }
console.log('avg', Math.round(sum/30), 'max', max);
