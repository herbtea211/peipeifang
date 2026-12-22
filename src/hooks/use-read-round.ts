import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { waitForApi } from '@/utils/api-wait';

type ReadRoundStatus = 'idle' | 'loading' | 'ready' | 'failed';

export function useReadRound<T>({
  load,
  accept,
  initiallyLoading = false,
  onStart,
  timeoutMs,
}: {
  load: () => Promise<T>;
  accept: (value: T) => void;
  initiallyLoading?: boolean;
  onStart?: () => void;
  timeoutMs?: number | (() => number | undefined);
}) {
  const [round, setRound] = useState<{ status: ReadRoundStatus; id: number }>({
    status: initiallyLoading ? 'loading' : 'idle',
    id: 0,
  });
  const generation = useRef(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const invalidate = useCallback((resetLoading = false) => {
    const id = ++generation.current;
    inFlight.current = false;
    if (resetLoading && mounted.current) setRound({ status: 'loading', id });
  }, []);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      invalidate();
    };
  }, [invalidate]);

  useLayoutEffect(() => {
    if (round.id === generation.current && (round.status === 'ready' || round.status === 'failed')) {
      inFlight.current = false;
    }
  }, [round]);

  const start = useCallback(async ({ supersede = false } = {}) => {
    if (!mounted.current || (inFlight.current && !supersede)) return;
    const id = ++generation.current;
    inFlight.current = true;

    async function attempt() {
      const result = await waitForApi(load(), typeof timeoutMs === 'function' ? timeoutMs() : timeoutMs);
      if (result.kind !== 'fulfilled') throw result;
      return result.value;
    }

    try {
      onStart?.();
      setRound({ status: 'loading', id });
      let value: T;
      try {
        value = await attempt();
      } catch {
        if (id !== generation.current) return;
        value = await attempt();
      }
      if (id !== generation.current) return;
      accept(value);
      if (id === generation.current) setRound({ status: 'ready', id });
    } catch {
      if (id === generation.current) setRound({ status: 'failed', id });
    }
  }, [accept, load, onStart, timeoutMs]);

  const reuse = useCallback((value: T) => {
    const id = ++generation.current;
    accept(value);
    setRound({ status: 'ready', id });
  }, [accept]);
  const getGeneration = useCallback(() => generation.current, []);
  return { status: round.status, roundId: round.id, start, invalidate, getGeneration, reuse };
}
