// Tiny synthesized sound effects (no audio files) and haptics. All calls are safe no-ops
// when audio is blocked, unsupported or muted.

let ctx: AudioContext | null = null;
let muted = false;

try {
  muted = globalThis.localStorage?.getItem('dt-muted') === '1';
} catch {
  muted = false;
}

export const isMuted = (): boolean => muted;

export const setMuted = (m: boolean): void => {
  muted = m;
  try {
    globalThis.localStorage?.setItem('dt-muted', m ? '1' : '0');
  } catch {
    /* storage may be blocked inside the post; the choice then lasts for this session only */
  }
};

const audio = (): AudioContext | null => {
  if (muted) return null;
  try {
    if (!ctx) {
      if (typeof globalThis.AudioContext !== 'function') return null;
      ctx = new globalThis.AudioContext();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

const noiseBuffer = (c: AudioContext, seconds: number): AudioBuffer => {
  const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};

// A soft snow crunch: short filtered noise burst. Larger animals sound lower.
export const step = (weight = 1): void => {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.09);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = (1500 + Math.random() * 500) / Math.max(0.6, weight);
  f.Q.value = 0.9;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
  src.stop(t + 0.1);
};

export const tick = (): void => {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.value = 660;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.06, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.08);
};

// Result jingle: rising notes for a strong reading, a gentle low pair otherwise.
export const result = (good: boolean): void => {
  const c = audio();
  if (!c) return;
  const notes = good ? [523.25, 659.25, 783.99, 1046.5] : [392, 329.63];
  notes.forEach((hz, i) => {
    const t = c.currentTime + i * 0.11;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.35);
  });
};

export const buzz = (ms: number): void => {
  if (muted) return;
  try {
    globalThis.navigator?.vibrate?.(ms);
  } catch {
    /* haptics unsupported */
  }
};
