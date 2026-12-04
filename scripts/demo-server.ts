import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { readFileSync, existsSync } from 'node:fs';
import { api } from '../src/server/routes/api';
import { redis } from '@devvit/web/server';

const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
await redis.hSet(`ugc:${yesterday}`, {
  snowfox: JSON.stringify({ id: `${yesterday}:snowfox`, author: 'snowfox', day: yesterday, trail: { species: 'fox', points: [{ x: 5, y: 15 }, { x: 50, y: 30 }, { x: 95, y: 40 }] } }),
});

const app = new Hono();
app.route('/api', api);
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', map: 'application/json' };
app.get('/*', (c) => {
  const p = c.req.path === '/' ? '/game.html' : c.req.path;
  const f = `dist/client${p}`;
  if (!existsSync(f)) return c.text('nf', 404);
  return c.body(readFileSync(f), 200, { 'content-type': types[p.split('.').pop() ?? ''] ?? 'application/octet-stream' });
});
serve({ fetch: app.fetch, port: 4173 });
console.log('demo on 4173');
