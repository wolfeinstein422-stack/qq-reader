// Loads something from QQ for a screen: shows loading, the result or a problem.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { QQError } from './qq/fetcher';

export interface Loaded<T> {
  data?: T;
  error?: QQError;
  loading: boolean;
  /** Load again; `fresh` skips the saved copy. True if it worked. */
  reload: (fresh?: boolean) => Promise<boolean>;
}

export function useQQ<T>(load: (fresh: boolean) => Promise<T>, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<{ data?: T; error?: QQError; loading: boolean }>({ loading: true });
  const run = useRef(0);
  
  const doLoad = useCallback(load, deps);

  const reload = useCallback(
    async (fresh = false): Promise<boolean> => {
      const id = ++run.current;
      setState((s) => ({ data: fresh ? s.data : undefined, loading: true }));
      try {
        const data = await doLoad(fresh);
        if (id === run.current) setState({ data, loading: false });
        return id === run.current;
      } catch (e) {
        const error = e instanceof QQError ? e : new QQError('Something went wrong reading this QQ page.', 'bad');
        if (id === run.current) setState((s) => ({ data: fresh ? s.data : undefined, error, loading: false }));
        return false;
      }
    },
    [doLoad],
  );

  useEffect(() => {
    void reload(false);
    return () => {
      run.current++;
    };
  }, [reload]);

  return { ...state, reload };
}
