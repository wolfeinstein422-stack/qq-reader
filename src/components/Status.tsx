// Loading and problem messages shared by every QQ page.
import type { QQError } from '../qq/fetcher';
import { logIn } from '../auth';
import { useSession } from '../qq/session';

export function Loading({ what = 'Loading…' }: { what?: string }) {
  return (
    <div class="status" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true" />
      <span>{what}</span>
    </div>
  );
}

export function Problem({ error, onRetry }: { error: QQError; onRetry?: () => void }) {
  const session = useSession();
  return (
    <div class="empty problem" role="alert">
      <p class="empty-heading">{error.kind === 'offline' ? 'No connection' : error.kind === 'noaccess' ? 'Members only' : "Couldn't open this"}</p>
      <p class="empty-text">{error.message}</p>
      <div class="problem-actions">
        {error.kind === 'noaccess' && !session.loggedIn && (
          <button type="button" class="btn primary" onClick={() => void logIn()}>
            Log in
          </button>
        )}
        {onRetry && error.kind !== 'notfound' && (
          <button type="button" class="btn" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
