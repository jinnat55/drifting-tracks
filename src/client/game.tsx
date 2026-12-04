import './index.css';

import type { ReactNode } from 'react';
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Answer, PublicScene, Species } from '../shared/engine';
import type { GuessResponse, InitResponse } from '../shared/api';
import { drawScene } from './render';
import { trackAction, trackEnd, trackReady, trackStart } from './track';

const LABEL: Record<Species, string> = { fox: 'Fox', cat: 'Cat', deer: 'Deer', hare: 'Hare', mouse: 'Mouse' };
const OPTIONS: Species[] = ['fox', 'cat', 'deer', 'hare', 'mouse'];

type Board = { name: string; score: number }[];
type Verdict = { score: number; speciesCorrect: number; orderCorrect: boolean; answer: Answer | null; streak?: number; top?: Board; author?: string | null };

const post = async (url: string, body: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, json: (await r.json()) as Record<string, unknown> };
};

const SceneCanvas = ({ scene, sel, onPick }: { scene: PublicScene; sel: number | null; onPick?: (id: number) => void }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawScene(ref.current, scene, sel);
  }, [scene, sel]);
  return (
    <canvas
      ref={ref}
      width={560}
      height={560}
      className="w-full rounded-xl shadow-md"
      onClick={(e) => {
        if (!onPick) return;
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
  );
};

const Reader = ({
  scene,
  played,
  submitUrl,
  children,
}: {
  scene: PublicScene;
  played: Verdict | null;
  submitUrl: string;
  children?: (v: Verdict) => ReactNode;
}) => {
  const n = scene.trails.length;
  const [species, setSpecies] = useState<(Species | null)[]>(() => scene.trails.map(() => null));
  const [order, setOrder] = useState<number[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(played);
  const [msg, setMsg] = useState<string | null>(null);
  const ready = species.every((s) => s !== null) && order.length === n;

  const submit = useCallback(async () => {
    const r = await post(submitUrl, { species, order });
    if (!r.ok) {
      setMsg(r.status === 409 ? 'You already read these tracks.' : 'Could not submit. Try again.');
      return;
    }
    const j = r.json as unknown as GuessResponse;
    setVerdict({ score: j.score, speciesCorrect: j.speciesCorrect, orderCorrect: j.orderCorrect, answer: j.answer, streak: j.streak, top: j.top, author: (j as { author?: string }).author ?? null });
    void trackEnd(j.score, j.speciesCorrect === n && j.orderCorrect);
  }, [species, order, submitUrl, n]);

  return (
    <div className="flex flex-col gap-3">
      <SceneCanvas scene={scene} sel={sel} onPick={setSel} />
      {!verdict && (
        <>
          <p className="text-sm text-slate-600">Name each trail&apos;s animal, then mark the order they passed (oldest first).</p>
          {scene.trails.map((t) => (
            <div key={t.id} className={`rounded-lg border p-2 ${sel === t.id ? 'border-orange-400 bg-orange-50' : 'border-slate-200 bg-white'}`}>
              <div className="mb-1 flex items-center justify-between text-sm font-medium">
                <button onClick={() => setSel(t.id)}>Trail {String.fromCharCode(65 + t.id)}</button>
                <button
                  className={`rounded-full px-3 py-1 text-xs ${order.includes(t.id) ? 'bg-slate-800 text-white' : 'bg-slate-200'}`}
                  onClick={() => setOrder((o) => (o.includes(t.id) ? o.filter((x) => x !== t.id) : [...o, t.id]))}
                >
                  {order.includes(t.id) ? `Passed #${order.indexOf(t.id) + 1}` : 'Set order'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {OPTIONS.map((o) => (
                  <button
                    key={o}
                    onClick={() => {
                      void trackStart();
                      setSpecies((s) => s.map((v, i) => (i === t.id ? o : v)));
                    }}
                    className={`rounded-full px-3 py-1 text-xs ${species[t.id] === o ? 'bg-orange-600 text-white' : 'bg-slate-100'}`}
                  >
                    {LABEL[o]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button disabled={!ready} onClick={submit} className="rounded-full bg-orange-600 py-3 font-semibold text-white disabled:opacity-40">
            Lock in my reading
          </button>
          {msg && <p className="text-sm text-red-700">{msg}</p>}
        </>
      )}
      {verdict && (
        <div className="rounded-lg bg-white p-3 text-sm shadow">
          <p className="text-base font-semibold">Score {verdict.score}</p>
          <p>
            {verdict.speciesCorrect} of {n} animals right; order {verdict.orderCorrect ? 'right' : 'not quite'}.
          </p>
          {verdict.answer && (
            <p className="mt-1 text-slate-600">
              It was: {verdict.answer.species.map((s, i) => `${String.fromCharCode(65 + i)} ${LABEL[s]}`).join(', ')}; order{' '}
              {verdict.answer.order.map((i) => String.fromCharCode(65 + i)).join(' → ')}.
            </p>
          )}
          {children?.(verdict)}
        </div>
      )}
    </div>
  );
};

const Today = ({ data }: { data: InitResponse }) => (
  <Reader
    scene={data.scene}
    played={data.played ? { ...data.played, answer: data.played.answer, streak: data.streak, top: data.top } : null}
    submitUrl="/api/guess"
  >
    {(v) => (
      <div className="mt-2">
        <p className="text-slate-600">
          Streak: {v.streak ?? data.streak} day{(v.streak ?? data.streak) === 1 ? '' : 's'}. New tracks every day.
        </p>
        {(v.top ?? data.top).map((r, i) => (
          <div key={r.name} className="flex justify-between">
            <span>
              {i + 1}. u/{r.name}
            </span>
            <span>{r.score}</span>
          </div>
        ))}
      </div>
    )}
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
  if (!v) return <p className="p-4 text-slate-500">Looking for a visitor&hellip;</p>;
  if (!v.available) return <p className="rounded-lg bg-white p-4 text-slate-600">No visitor trail yet. Leave one today and it appears tomorrow.</p>;
  const played = v.played ? { ...v.played, answer: v.answer } : null;
  return (
    <div>
      <p className="mb-2 text-sm text-slate-600">A trail left by another player (or the park ranger on quiet days).</p>
      <Reader scene={v.scene} played={played} submitUrl="/api/visitor/guess">
        {(vd) => (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {(vd.author ?? v.author) && <p className="w-full text-slate-600">Left by {vd.author ?? v.author}.</p>}
            <span className="text-slate-600">{voted ? 'Thanks, noted.' : 'Was it readable?'}</span>
            {(['clear', 'murky'] as const).map((k) => (
              <button
                key={k}
                disabled={voted}
                className={`rounded-full border px-4 py-1 font-medium ${voted ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-slate-400 bg-white text-slate-800 active:bg-orange-100'}`}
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
            {voteErr && <p className="w-full text-red-700">{voteErr}</p>}
          </div>
        )}
      </Reader>
    </div>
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
    ctx.fillStyle = '#d93900';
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
    <div className="flex flex-col gap-3">
      <canvas
        ref={ref}
        width={560}
        height={560}
        className="w-full rounded-xl shadow-md"
        onClick={(e) => {
          if (preview || done || pts.length >= 5) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setPts((p) => [...p, { x: Math.round(((e.clientX - rect.left) / rect.width) * 100), y: Math.round(((e.clientY - rect.top) / rect.height) * 100) }]);
        }}
      />
      <div className="flex flex-wrap gap-1">
        {OPTIONS.map((o) => (
          <button key={o} onClick={() => { setSpecies(o); setPreview(null); }} className={`rounded-full px-3 py-1 text-xs ${species === o ? 'bg-orange-600 text-white' : 'bg-slate-100'}`}>
            {LABEL[o]}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-600">{msg}</p>
      <div className="flex gap-2">
        <button className="flex-1 rounded-full bg-slate-200 py-2" onClick={() => { setPts([]); setPreview(null); setDone(false); }}>
          Clear
        </button>
        <button className="flex-1 rounded-full bg-slate-800 py-2 text-white disabled:opacity-40" disabled={pts.length < 3 || done} onClick={check}>
          Check
        </button>
        <button className="flex-1 rounded-full bg-orange-600 py-2 text-white disabled:opacity-40" disabled={!preview || done} onClick={leave}>
          Leave it
        </button>
      </div>
    </div>
  );
};

export const App = () => {
  const [data, setData] = useState<InitResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'today' | 'visitor' | 'leave'>('today');

  useEffect(() => {
    void trackReady();
    fetch('/api/init').then((r) => r.json() as Promise<InitResponse>).then(setData).catch(() => setErr('Could not load today’s tracks.'));
  }, []);

  if (err) return <div className="p-6 text-center text-slate-700">{err}</div>;
  if (!data) return <div className="p-6 text-center text-slate-500">Reading the snow&hellip;</div>;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 bg-slate-50 p-3 text-slate-800">
      <h1 className="text-lg font-semibold">What walked here last night?</h1>
      <div className="flex gap-1 text-sm">
        {([['today', 'Today'], ['visitor', 'Visitor'], ['leave', 'Leave a trail']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-full py-2 ${tab === k ? 'bg-slate-800 text-white' : 'bg-slate-200'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'today' && <Today data={data} />}
      {tab === 'visitor' && <Visitor />}
      {tab === 'leave' && <Editor />}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
