import { telemetry } from '@devvit/analytics/client/reddit';

// Journeys: fire only on committed actions; never block the game if telemetry is dropped.
const safe = async (fn: () => Promise<unknown>): Promise<void> => {
  try {
    await fn();
  } catch {
    /* telemetry is best-effort */
  }
};

let started = false;

export const trackReady = (): Promise<void> => safe(() => telemetry.appReady());

export const trackStart = (): Promise<void> =>
  safe(async () => {
    if (started) return;
    started = true;
    await telemetry.startJourney();
  });

export const trackAction = (action: string): Promise<void> => safe(() => telemetry.interaction({ action }));

export const trackEnd = (score: number, win: boolean): Promise<void> =>
  safe(async () => {
    await telemetry.endJourney({ complete: true, game: { win, score } });
    started = false;
  });
