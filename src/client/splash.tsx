import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-100 to-sky-200 p-4 text-center">
    <h1 className="text-2xl font-semibold text-slate-800">Something crossed the snow last night.</h1>
    <p className="text-slate-600">Read the prints. Work out who came, and in what order.</p>
    <button
      className="rounded-full bg-orange-600 px-6 py-3 font-semibold text-white"
      onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
    >
      Read today&apos;s tracks
    </button>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
