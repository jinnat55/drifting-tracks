import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => (
  <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
    <p className="mono text-[11px]" style={{ color: 'var(--rust)' }}>
      Field log &middot; fresh snow
    </p>
    <h1 className="serif text-3xl font-bold italic leading-tight">Something crossed the snow last night.</h1>
    <p className="max-w-xs text-sm opacity-80">Read the prints. Work out who came, and in what order.</p>
    <button className="btn btn-rust px-6" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
      Read today&apos;s tracks
    </button>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
