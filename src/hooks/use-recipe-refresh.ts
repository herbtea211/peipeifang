import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { useReadRound } from '@/hooks/use-read-round';
import type { Recipe } from '@/types/recipe';

export function useRecipeRefresh(
  load: () => Promise<Recipe[]>, accept: (recipes: Recipe[]) => void, acquire: () => (() => void) | undefined,
) {
  const lease = useRef<(() => void) | undefined>(undefined);
  const [cancelled, setCancelled] = useState(false);
  const { start, invalidate, status } = useReadRound({ load, accept, timeoutMs: 3000 });
  const release = useCallback(() => {
    const finish = lease.current;
    lease.current = undefined;
    finish?.();
  }, []);

  const invalidateRefresh = useCallback(() => {
    if (!lease.current) return;
    invalidate();
    release();
  }, [invalidate, release]);

  const cancel = useCallback(() => {
    if (!lease.current) return;
    invalidateRefresh();
    setCancelled(true);
  }, [invalidateRefresh]);

  useLayoutEffect(() => invalidateRefresh, [invalidateRefresh]);
  useLayoutEffect(() => {
    if (status === 'ready' || status === 'failed') release();
  }, [release, status]);

  const refresh = useCallback(() => {
    if (lease.current) return;
    const finish = acquire();
    if (!finish) return;
    lease.current = finish;
    setCancelled(false);
    void start();
  }, [acquire, start]);
  const isRefreshing = useCallback(() => lease.current !== undefined, []);
  return { refresh, cancel, isRefreshing, refreshing: status === 'loading' && !cancelled };
}
