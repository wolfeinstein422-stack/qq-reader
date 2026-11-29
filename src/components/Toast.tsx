// Short message at the bottom of the screen that goes away by itself.
import { useEffect, useState } from 'preact/hooks';
import { onAuthNote } from '../auth';

export function Toast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => onAuthNote(setMsg), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? (
    <div class="toast" role="status" aria-live="polite">
      {msg}
    </div>
  ) : null;
}
