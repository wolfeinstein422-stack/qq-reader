// "Are you sure?" box drawn by the app (not the browser's pop-up, which can freeze the app).
import { useEffect, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';

interface Ask {
  title: string;
  text: string;
  yes: string;
  onYes: () => void;
}

const listeners = new Set<(a: Ask | null) => void>();
export function confirm(ask: Ask): void {
  for (const l of listeners) l(ask);
}

export function ConfirmSheet() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    listeners.add(setAsk);
    return () => void listeners.delete(setAsk);
  }, []);
  useEffect(() => (ask ? closeOnBack(() => setAsk(null)) : undefined), [ask]);
  if (!ask) return null;
  return (
    <div class="sheet-layer">
      <div class="sheet-backdrop" onClick={() => setAsk(null)} />
      <div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="sheet-title">
        <h2 id="sheet-title" class="sheet-title">{ask.title}</h2>
        <p class="sheet-text">{ask.text}</p>
        <div class="sheet-buttons">
          <button type="button" class="btn" onClick={() => setAsk(null)}>Cancel</button>
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              setAsk(null);
              ask.onYes();
            }}
          >
            {ask.yes}
          </button>
        </div>
      </div>
    </div>
  );
}
