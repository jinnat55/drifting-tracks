import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';

// Journeys adapter for Hono (the SDK ships an Express router; same endpoints and payloads).
export const telemetryRoutes = new Hono();

telemetryRoutes.post('/journey/start', async (c) => c.json(await telemetry.startJourney()));
telemetryRoutes.post('/journey/app-ready', async (c) => c.json(await telemetry.appReady()));
telemetryRoutes.post('/journey/interaction', async (c) => {
  const b = await c.req.json<{ journeyId?: string; action?: string; actionDetails?: string }>();
  if (typeof b.action !== 'string' || b.action.length === 0 || b.action.length > 64) return c.json({ error: 'bad action' }, 400);
  return c.json(
    await telemetry.journeyInteraction({ journeyId: b.journeyId ?? '', action: b.action, actionDetails: (b.actionDetails ?? '').slice(0, 64) })
  );
});
telemetryRoutes.post('/journey/end', async (c) => {
  const b = await c.req.json<{ journeyId?: string; complete?: boolean; game?: { win?: boolean; score?: number } }>();
  return c.json(
    await telemetry.endJourney({
      journeyId: b.journeyId ?? '',
      complete: b.complete ?? false,
      ...(b.game ? { game: { win: b.game.win === true, score: Number(b.game.score ?? 0) } } : {}),
    })
  );
});
