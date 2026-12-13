"use client";

/** Loads data from the API in a client component, with optional polling and manual reload. */
import { useCallback, useEffect, useRef, useState } from "react";

/** State returned by useApi. */
export interface ApiState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/**
 * Calls `load` on mount, whenever `key` changes, on reload(), and every `pollMs` if given.
 * Keeps showing the last good data while a poll is in flight.
 */
export function useApi<T>(
  load: () => Promise<T>,
  key: string,
  pollMs?: number,
): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let active = true;
    async function run(): Promise<void> {
      try {
        const next = await loadRef.current();
        if (!active) return;
        setData(next);
        setError(null);
      } catch (err) {
        if (active) setError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void run();
    const timer = pollMs ? setInterval(() => void run(), pollMs) : undefined;
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [key, pollMs, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data, error, loading, reload };
}
