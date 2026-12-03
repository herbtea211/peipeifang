import { useIsFocused, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';

import { API_TIMEOUT_MS } from '@/constants/api';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';

async function readWithTimeout<T>(load: () => Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      load(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Recipe read timed out')), API_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function useRecipePageRead<T>(
  load: () => Promise<T>, accept: (value: T) => void, { enabled = true, once = false } = {},
) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const registerGuard = useContext(RecipeTabGuardContext);
  const [round, setRound] = useState<{ status: 'loading' | 'ready' | 'failed'; id: number }>({
    status: enabled ? 'loading' : 'ready', id: 0,
  });
  const { status } = round;
  const generation = useRef(0);
  const blocked = useRef(enabled);
  const inFlight = useRef(false);
  const completed = useRef(false);
  const tabGuard = useCallback(() => blocked.current, []);

  const read = useCallback(async (supersede = false) => {
    if (!navigation.isFocused() || (inFlight.current && !supersede)) return;
    const id = ++generation.current;
    blocked.current = true;
    inFlight.current = true;
    registerGuard(tabGuard, 'read');
    setRound({ status: 'loading', id });
    try {
      let result: T;
      try {
        result = await readWithTimeout(load);
      } catch {
        if (id !== generation.current) return;
        result = await readWithTimeout(load);
      }
      if (id !== generation.current) return;
      accept(result);
      completed.current = true;
      setRound({ status: 'ready', id });
    } catch {
      if (id === generation.current) setRound({ status: 'failed', id });
    }
  }, [accept, load, navigation, registerGuard, tabGuard]);

  useLayoutEffect(() => {
    if (!enabled) return;
    function focus() {
      if (!once || !completed.current) void read();
    }
    function invalidate() {
      generation.current++;
      inFlight.current = false;
      blocked.current = true;
      registerGuard(tabGuard, 'release-read');
    }
    const removeFocus = navigation.addListener('focus', focus);
    const removeBlur = navigation.addListener('blur', () => {
      invalidate();
      if (!once || !completed.current) setRound({ status: 'loading', id: generation.current });
    });
    focus();
    return () => {
      removeFocus();
      removeBlur();
      invalidate();
    };
  }, [enabled, navigation, once, read, registerGuard, tabGuard]);

  useLayoutEffect(() => {
    if (status === 'loading' || round.id !== generation.current) return;
    inFlight.current = false;
    if (status === 'ready') {
      blocked.current = false;
      registerGuard(tabGuard, 'release-read');
    }
  }, [registerGuard, round.id, status, tabGuard]);

  usePreventRemove(enabled && focused && status !== 'ready');

  useLayoutEffect(() => {
    if (!focused || status !== 'failed') return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [focused, navigation, status]);

  const canInteract = useCallback(() => !blocked.current && navigation.isFocused(), [navigation]);
  const getReadGeneration = useCallback(() => generation.current, []);
  return { status, read, canInteract, getReadGeneration };
}
