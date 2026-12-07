import './index.css';

import type { ReactNode } from 'react';
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Answer, PublicScene, Species } from '../shared/engine';
import type { BoardRow, Fooled, GuessResponse, InitResponse } from '../shared/api';
import { drawScene } from './render';
import * as sfx from './sfx';
import { trackAction, trackEnd, trackReady, trackStart } from './track';

const LABEL: Record<Species, string> = { fox: 'Fox', cat: 'Cat', deer: 'Deer', hare: 'Hare', mouse: 'Mouse' };
const OPTIONS: Species[] = ['fox', 'cat', 'deer', 'hare', 'mouse'];

type Board = BoardRow[];
type Verdict = { score: number; speciesCorrect: number; orderCorrect: boolean; answer: Answer | null; streak?: number; top?: Board; author?: string | null; fooled?: Fooled | null; flair?: string | null };

const post = async (url: string, body: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, json: (await r.json()) as Record<string, unknown> };
};

const SceneCanvas = ({
  scene,
  sel,
  onPick,
  reveal,
  onRevealDone,
}: {
  scene: PublicScene;
  sel: number | null;
  onPick?: (id: number) => void;
  reveal?: number[] | null;
  onRevealDone?: () => void;
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onRevealDone);
  useEffect(() => {
    doneRef.current = onRevealDone;
  }, [onRevealDone]);

  useEffect(() => {
    if (!reveal && ref.current) drawScene(ref.current, scene, sel);
  }, [scene, sel, reveal]);

  useEffect(() => {
    const cv = ref.current;
    if (!reveal || !cv) return;
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      drawScene(cv, scene, null);
      doneRef.current?.();
      return;
    }
    let raf = 0;
    let lastSteps = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const r = drawScene(cv, scene, null, { order: reveal, t: now - t0 });
      if (r.steps > lastSteps) {
        sfx.step();
        lastSteps = r.steps;
      }
      if (r.done) {
        doneRef.current?.();
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [scene, reveal]);

  return (
    <Plate>
      <canvas
        ref={ref}
        width={560}
        height={560}
        onClick={(e) => {
          if (!onPick || reveal) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * scene.width;
          const y = ((e.clientY - rect.top) / rect.height) * scene.height;
          let best: { id: number; d: number } | null = null;
          for (const t of scene.trails)
            for (const p of t.prints) {
              const d = Math.hypot(p.x - x, p.y - y);
              if (!best || d < best.d) best = { id: t.id, d };
            }
          if (best && best.d < 12) onPick(best.id);
        }}
      />
    </Plate>
  );
};

const Plate = ({ children }: { children: ReactNode }) => (
  <div className="plate-box">
    <div className="plate-sq">
      <span className="tape" style={{ left: -12, top: -5, transform: 'rotate(-28deg)' }} />
      <span className="tape" style={{ right: -12, top: -5, transform: 'rotate(26deg)' }} />
      {children}
    </div>
  </div>
);

const letter = (i: number): string => String.fromCharCode(65 + i);

const Reader = ({
  scene,
  played,
  submitUrl,
  note,
  children,
}: {
  scene: PublicScene;
  played: Verdict | null;
  submitUrl: string;
  note?: string;
  children?: (v: Verdict) => ReactNode;
}) => {
  const n = scene.trails.length;
  const [species, setSpecies] = useState<(Species | null)[]>(() => scene.trails.map(() => null));
  const [order, setOrder] = useState<number[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(played);
  const [msg, setMsg] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const goodRef = useRef(false);
  const ready = species.every((s) => s !== null) && order.length === n;

  const submit = useCallback(async () => {
    const r = await post(submitUrl, { species, order });
    if (!r.ok) {
      setMsg(r.status === 409 ? 'You already read these tracks.' : 'Could not submit. Try again.');
      return;
    }
    const j = r.json as unknown as GuessResponse;
    setVerdict({ score: j.score, speciesCorrect: j.speciesCorrect, orderCorrect: j.orderCorrect, answer: j.answer, streak: j.streak, top: j.top, author: null, fooled: j.fooled, flair: j.flair });
    goodRef.current = j.speciesCorrect === n && j.orderCorrect;
    setRevealing(true);
    sfx.buzz(14);
    void trackEnd(j.score, j.speciesCorrect === n && j.orderCorrect);
  }, [species, order, submitUrl, n]);

  const finishReveal = useCallback(() => {
    setRevealing(false);
    sfx.result(goodRef.current);
    sfx.buzz(goodRef.current ? 40 : 18);
  }, []);

  return (
    <div className="reader">
      <SceneCanvas
        scene={scene}
        sel={sel}
        onPick={setSel}
        reveal={revealing && verdict?.answer ? verdict.answer.order : null}
        onRevealDone={finishReveal}
      />
      <div className="panel">
        {note && !verdict && <p className="mono text-[10px] opacity-70">{note}</p>}
        {revealing && <p className="serif py-6 text-center text-lg italic">Watch who walked first&hellip;</p>}
        {!verdict &&
          scene.trails.map((t) => (
            <div key={t.id} className="card" data-on={sel === t.id}>
              <div className="flex items-center gap-2">
                <button className="badge" aria-label={`Highlight trail ${letter(t.id)}`} onClick={() => setSel(t.id)}>
                  {letter(t.id)}
                </button>
                <div className="flex min-w-0 flex-1 gap-1">
                  {OPTIONS.map((o) => (
                    <button
                      key={o}
                      aria-pressed={species[t.id] === o}
                      onClick={() => {
                        sfx.tick();
                        void trackStart();
                        setSpecies((s) => s.map((v, i) => (i === t.id ? o : v)));
                      }}
                      className="chip chip-fit"
                    >
                      {LABEL[o]}
                    </button>
                  ))}
                </div>
                <button
                  className="chip mono shrink-0"
                  aria-pressed={order.includes(t.id)}
                  onClick={() => {
                    sfx.tick();
                    setOrder((o) => (o.includes(t.id) ? o.filter((x) => x !== t.id) : [...o, t.id]));
                  }}
                >
                  {order.includes(t.id) ? `#${order.indexOf(t.id) + 1}` : 'Order'}
                </button>
              </div>
            </div>
          ))}
        {!verdict && (
          <>
            <button disabled={!ready} onClick={submit} className="btn btn-rust">
              {ready ? 'Lock in my reading' : 'Name every trail, then set the order'}
            </button>
            {msg && <p className="text-sm text-red-800">{msg}</p>}
          </>
        )}
        {verdict && !revealing && (
          <div className="card">
            <div className="flex items-baseline justify-between">
              <p className="serif text-2xl font-bold">Score {verdict.score}</p>
              {verdict.answer && (
                <button className="chip mono" onClick={() => setRevealing(true)}>
                  Replay
                </button>
              )}
            </div>
            <p className="text-sm">
              {verdict.speciesCorrect} of {n} animals right; order {verdict.orderCorrect ? 'right' : 'not quite'}.
            </p>
            {verdict.answer && (
              <p className="mt-1 text-sm opacity-80">
                It was: {verdict.answer.species.map((s, i) => `${letter(i)} ${LABEL[s]}`).join(', ')}; order {verdict.answer.order.map(letter).join(' → ')}.
              </p>
            )}
            {children?.(verdict)}
          </div>
        )}
      </div>
    </div>
  );
};

const GUIDE = (n: number) => [
  { title: `${n} animals crossed the snow`, body: 'Each trail is one animal. Tap a trail or its letter to light it up and follow it with your eye.' },
  {
    title: 'Name each animal',
    body: 'Hare: two long hind prints land ahead of two small front prints. Fox: a straight line of narrow prints with claw marks. Cat: round prints, no claws. Deer: split hoof, the pointed end shows the direction. Mouse: tiny prints in a bounding line.',
  },
  { title: 'Then tell who came first', body: 'Where two trails cross, the newer animal tramples the older prints. Press Order in the order they passed, oldest first, then lock it in and watch the night replay.' },
];

const Guide = ({ onClose, count }: { onClose: () => void; count: number }) => {
  const [i, setI] = useState(0);
  const steps = GUIDE(count);
  const g = steps[i] ?? steps[0];
  const last = i === steps.length - 1;
  return (
    <div className="overlay">
      <div className="w-full max-w-sm rounded-xl border-2 p-4" style={{ background: 'var(--paper)', borderColor: 'var(--ink)' }}>
        <p className="mono text-[11px]" style={{ color: 'var(--rust)' }}>
          Ranger&apos;s note {i + 1} of {steps.length}
        </p>
        <p className="serif mt-1 text-xl font-bold">{g?.title}</p>
        <p className="mt-2 text-sm leading-relaxed">{g?.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <button className="text-sm underline opacity-70" onClick={onClose}>
            Skip
          </button>
          <button className="btn btn-rust" onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Got it' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};

const Today = ({ data }: { data: InitResponse }) => (
  <Reader
    scene={data.scene}
    played={data.played ? { ...data.played, answer: data.played.answer, streak: data.streak, top: data.top, fooled: data.fooled } : null}
    submitUrl="/api/guess"
  >
    {(v) => {
      const streak = v.streak ?? data.streak;
      const fooled = v.fooled ?? data.fooled;
      return (
        <div className="mt-2 text-sm">
          <p className="opacity-80">
            Streak: {streak} day{streak === 1 ? '' : 's'}. New tracks every day.
            {v.flair ? ` Flair: ${v.flair}.` : ''}
          </p>
          {fooled && (
            <p className="mt-1 opacity-80">
              {fooled.readers} readers: {fooled.wrong.map((w, i) => `${letter(i)} ${w}% wrong`).join(', ')}.
            </p>
          )}
          <div className="mt-2 border-t pt-1" style={{ borderColor: 'rgba(31,42,48,0.3)' }}>
            {(v.top ?? data.top).map((r, i) => (
              <div key={r.name} className="flex items-center justify-between py-0.5">
                <span className="flex items-center gap-2">
                  {r.avatar ? (
                    <img
                      src={r.avatar}
                      alt=""
                      className="h-6 w-6 rounded-full"
                      onError={(e) => {
                        e.currentTarget.style.visibility = 'hidden';
                      }}
                    />
                  ) : (
                    <span className="h-6 w-6 rounded-full" style={{ background: 'var(--paper-2)' }} />
                  )}
                  {i + 1}. u/{r.name}
                </span>
                <span className="mono">{r.score}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }}
  </Reader>
);

type VisitorData =
  | { available: false }
  | { available: true; scene: PublicScene; played: Verdict | null; answer: Answer | null; author: string | null; tally: { clear: number; murky: number } | null };

const Visitor = () => {
  const [v, setV] = useState<VisitorData | null>(null);
  const [voted, setVoted] = useState(false);
  const [voteErr, setVoteErr] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/visitor').then((r) => r.json()).then((j) => setV(j as VisitorData)).catch(() => setV({ available: false }));
  }, []);
  if (!v) return <p className="serif p-4 italic opacity-70">Looking for a visitor&hellip;</p>;
  if (!v.available) return <p className="card serif m-1 p-4">No visitor trail yet. Leave one today and it appears tomorrow.</p>;
  const played = v.played ? { ...v.played, answer: v.answer } : null;
  return (
    <Reader scene={v.scene} played={played} submitUrl="/api/visitor/guess" note="Left by another player, or the park ranger on quiet days">
      {(vd) => (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {(vd.author ?? v.author) && <p className="w-full opacity-80">Left by {vd.author ?? v.author}.</p>}
          <span className="opacity-80">{voted ? 'Thanks, noted.' : 'Was it readable?'}</span>
          {(['clear', 'murky'] as const).map((k) => (
            <button
              key={k}
              disabled={voted}
              className="chip"
              onClick={async () => {
                const r = await post('/api/visitor/rate', { vote: k });
                if (r.ok) {
                  setVoted(true);
                  setVoteErr(null);
                } else {
                  setVoteErr('Could not save your vote. Try again.');
                }
              }}
            >
              {k === 'clear' ? 'Clear' : 'Murky'}
            </button>
          ))}
          {voteErr && <p className="w-full text-red-800">{voteErr}</p>}
        </div>
      )}
    </Reader>
  );
};

const Editor = () => {
  const [species, setSpecies] = useState<Species>('fox');
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  const [preview, setPreview] = useState<PublicScene | null>(null);
  const [msg, setMsg] = useState<string>('Tap 3 to 5 points on the snow to draw the path.');
  const [done, setDone] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (preview) {
      drawScene(c, preview, 2);
      return;
    }
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#eaf1fb');
    g.addColorStop(1, '#c6d6ec');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(40,60,100,0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x * 5.6, p.y * 5.6) : ctx.moveTo(p.x * 5.6, p.y * 5.6)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#b84a1a';
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x * 5.6, p.y * 5.6, 7, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [pts, preview]);

  const check = async () => {
    const r = await post('/api/trail/validate', { species, points: pts });
    if (r.json['ok']) {
      setPreview(r.json['scene'] as PublicScene);
      setMsg('Readable. Players will see it tomorrow among two other trails.');
    } else {
      setPreview(null);
      setMsg(String(r.json['reason'] ?? 'Not readable yet.'));
    }
  };
  const leave = async () => {
    const r = await post('/api/trail/submit', { species, points: pts });
    if (r.ok) {
      void trackAction('trail_left');
      setDone(true);
      setMsg('Trail left. It drifts to other players tomorrow.');
    } else setMsg(String(r.json['reason'] ?? r.json['message'] ?? 'Could not leave it.'));
  };

  return (
    <div className="reader">
      <Plate>
        <canvas
          ref={ref}
          width={560}
          height={560}
          onClick={(e) => {
            if (preview || done || pts.length >= 5) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setPts((p) => [...p, { x: Math.round(((e.clientX - rect.left) / rect.width) * 100), y: Math.round(((e.clientY - rect.top) / rect.height) * 100) }]);
          }}
        />
      </Plate>
      <div className="panel">
        <div className="card">
          <p className="mono mb-1 text-[10px] opacity-70">Whose trail?</p>
          <div className="flex flex-wrap gap-1">
            {OPTIONS.map((o) => (
              <button
                key={o}
                aria-pressed={species === o}
                onClick={() => {
                  setSpecies(o);
                  setPreview(null);
                }}
                className="chip"
              >
                {LABEL[o]}
              </button>
            ))}
          </div>
        </div>
        <p className="text-sm opacity-80">{msg}</p>
        <div className="flex gap-2">
          <button
            className="btn flex-1"
            onClick={() => {
              setPts([]);
              setPreview(null);
              setDone(false);
              setMsg('Tap 3 to 5 points on the snow to draw the path.');
            }}
          >
            Clear
          </button>
          <button className="btn btn-ink flex-1" disabled={pts.length < 3 || done} onClick={check}>
            Check
          </button>
          <button className="btn btn-rust flex-1" disabled={!preview || done} onClick={leave}>
            Leave it
          </button>
        </div>
      </div>
    </div>
  );
};

export const App = () => {
  const [data, setData] = useState<InitResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'today' | 'visitor' | 'leave'>('today');
  const [muted, setMuted] = useState(sfx.isMuted());
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    void trackReady();
    fetch('/api/init')
      .then((r) => r.json() as Promise<InitResponse>)
      .then((d) => {
        setData(d);
        setGuide(!d.tutorialSeen && !d.played);
      })
      .catch(() => setErr('Could not load today’s tracks.'));
  }, []);

  if (err) return <div className="serif p-6 text-center">{err}</div>;
  if (!data) return <div className="serif p-6 text-center italic opacity-70">Reading the snow&hellip;</div>;
  return (
    <div className="notebook">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="serif text-2xl font-bold italic leading-none">Drifting Tracks</h1>
          <p className="mono mt-1 text-[10px] opacity-70">Field log &middot; {data.seed}</p>
        </div>
        <button
          aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          className="chip mono"
          onClick={() => {
            sfx.setMuted(!muted);
            setMuted(!muted);
            if (muted) sfx.tick();
          }}
        >
          {muted ? 'Sound off' : 'Sound on'}
        </button>
      </header>
      <nav className="flex gap-1" role="tablist">
        {([['today', 'Today'], ['visitor', 'Visitor'], ['leave', 'Leave a trail']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="tab">
            {l}
          </button>
        ))}
      </nav>
      <main className="flex min-h-0 flex-1 flex-col">
        {tab === 'today' && <Today data={data} />}
        {tab === 'visitor' && <Visitor />}
        {tab === 'leave' && <Editor />}
      </main>
      {guide && (
        <Guide
          count={data.scene.trails.length}
          onClose={() => {
            setGuide(false);
            void post('/api/tutorial/seen', {});
          }}
        />
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
