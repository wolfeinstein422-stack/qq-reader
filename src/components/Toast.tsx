// Short message at the bottom of the screen that goes away by itself.
import { useEffect, useState } from 'preact/hooks';
import { onAuthNote } from '../auth';

export function Toast() {
  const [note, setNote] = useState<{ msg: string; ms: number } | null>(null);
  useEffect(() => onAuthNote((msg, ms = 3500) => setNote({ msg, ms })), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.ms);
    return () => clearTimeout(t);
  }, [note]);
  const msg = note?.msg;
  return msg ? (
    <div class="toast" role="status" aria-live="polite">
      {msg}
    </div>
  ) : null;
}
