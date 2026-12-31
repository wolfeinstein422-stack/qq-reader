// "Back up to a file" on the Settings page.
import { useState } from 'preact/hooks';
import { backupName, BackupError, describe, lastBackup, makeBackup, noteBackup, readBackup, restoreBackup } from '../backup/backup';
import { phone, toBase64 } from '../phone';
import { savedLabel } from '../ui/format';
import { showNote } from '../auth';
import { checkSettings } from '../checks/store';
import { nativeChecks } from '../checks/native';
import { confirm } from './ConfirmSheet';

/** After a restore the app starts again, so every page shows the restored data. */
let restart = () => location.reload();
export function setRestartForTest(fn: () => void): void {
  restart = fn;
}

export function BackupCard() {
  const [last, setLast] = useState(lastBackup);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const native = phone().native;

  const run = (job: () => Promise<void>, failed: string) => async () => {
    setBusy(true);
    setProblem('');
    try {
      await job();
    } catch (e) {
      setProblem(e instanceof BackupError ? e.message : failed);
    }
    setBusy(false);
  };

  const backUp = run(async () => {
    const ok = await phone().saveFile({ name: backupName(), mime: 'application/json', base64: toBase64(makeBackup()) });
    if (!ok) return;
    noteBackup();
    setLast(lastBackup());
    showNote('Backup saved', 2500);
  }, "The backup couldn't be saved. Try another place.");

  const restore = run(async () => {
    const text = await phone().openFile();
    if (text === null) return;
    const b = readBackup(text);
    confirm({
      title: 'Restore this backup?',
      text: `Made ${b.at ? new Date(b.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'at an unknown time'} with version ${b.version || 'unknown'}: ${describe(b)}. It replaces what the app has now. Chapters saved for offline reading and your QQ login stay as they are.`,
      yes: 'Restore',
      onYes: () => {
        try {
          restoreBackup(b);
          // On a new phone Android hasn't been asked yet whether alerts may show.
          if (checkSettings().on) void nativeChecks().askNotifications().finally(restart);
          else restart();
        } catch (e) {
          setProblem(e instanceof BackupError ? e.message : "The backup couldn't be restored.");
        }
      },
    });
  }, "That file couldn't be opened.");

  return (
    <div class="set-card">
      <span class="set-switch-label">Back up to a file</span>
      <p class="set-hint">Library, shelves, notes, reading spots, bookmarks, history and settings. Not your QQ login or saved chapters. Keep the file private: it shows what you read.</p>
      <div class="card-buttons">
        <button type="button" class="btn small primary" disabled={busy || !native} onClick={() => void backUp()}>Back up now</button>
        <button type="button" class="btn small" disabled={busy || !native} onClick={() => void restore()}>Restore…</button>
      </div>
      {problem && <p class="save-problem" role="alert">{problem}</p>}
      <p class="set-hint">{!native ? 'Works in the phone app only.' : last ? `Last backup: ${savedLabel(last)}` : 'No backup yet.'}</p>
    </div>
  );
}
