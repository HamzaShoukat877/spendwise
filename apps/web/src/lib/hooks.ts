'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from './api';

/** Minimal data hook: loads on mount and when `path` changes; `reload()` refetches. Errors show in the page. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<ApiError | undefined>();
  const [loading, setLoading] = useState(path !== null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    setLoading(true);
    api<T>(path)
      .then((d) => !cancelled && (setData(d), setError(undefined)))
      .catch((e: unknown) => !cancelled && setError(ApiError.from(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export interface ActionOptions<A extends unknown[], R> {
  /** Toast shown when the action succeeds. */
  success?: string | ((result: R, ...args: A) => string | undefined);
  /** Show a toast when it fails (default true). Return false for errors the page handles itself. */
  errorToast?: boolean | ((error: ApiError) => boolean);
}

/** Wraps a mutation with pending and error state, and toasts the outcome in plain English. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>, options: ActionOptions<A, R> = {}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | undefined>();
  const opts = useRef(options);
  opts.current = options;

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      setPending(true);
      setError(undefined);
      try {
        const result = await fn(...args);
        const { success } = opts.current;
        const text = typeof success === 'function' ? success(result, ...args) : success;
        if (text) toast.success(text);
        return result;
      } catch (e) {
        const err = ApiError.from(e);
        setError(err);
        const { errorToast = true } = opts.current;
        if (typeof errorToast === 'function' ? errorToast(err) : errorToast) {
          // One toast per kind of error, so repeated clicks update it instead of stacking copies.
          toast.error(err.human.title, { id: `${err.code}:${err.human.title}`, description: err.human.description, duration: 8000 });
        }
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );
  return { run, pending, error, clearError: () => setError(undefined) };
}
