import { useFocusEffect } from 'expo-router';
import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/api';

/**
 * Loads data for a screen, reloads when the screen comes back into focus, and optionally polls
 * (used while waiting for the other person in a job).
 */
export function useAsync<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  opts: { pollMs?: number } = {},
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const mounted = useRef(true);

  const run = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'refresh') setRefreshing(true);
    try {
      const value = await loadRef.current();
      if (mounted.current) {
        setData(value);
        setError(null);
      }
    } catch (e) {
      if (mounted.current) setError(errorMessage(e));
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Callers pass primitive deps (ids, flags); a string key keeps the effect's deps a literal array.
  const depKey = deps.map(String).join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: depKey stands for the caller's deps
  useEffect(() => {
    mounted.current = true;
    setLoading(true);
    run('initial');
    return () => {
      mounted.current = false;
    };
  }, [run, depKey]);

  useFocusEffect(
    useCallback(() => {
      run('silent');
      if (!opts.pollMs) return;
      const t = setInterval(() => run('silent'), opts.pollMs);
      return () => clearInterval(t);
    }, [run, opts.pollMs]),
  );

  return {
    data,
    error,
    loading,
    refreshing,
    reload: () => run('silent'),
    refresh: () => run('refresh'),
    setData,
  };
}
