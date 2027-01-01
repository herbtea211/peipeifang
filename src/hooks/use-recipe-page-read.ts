import { useIsFocused, useNavigation, usePreventRemove, useRoute } from 'expo-router';
import { useCallback, useContext, useLayoutEffect, useRef } from 'react';

import { RecipeOperationContext } from '@/hooks/recipe-operation-context';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useReadRound } from '@/hooks/use-read-round';

export function useRecipePageRead<T>(
  load: () => Promise<T>, accept: (value: T) => void,
  { enabled = true, once = false, getCached, timeoutMs, allowInitialNavigation }: {
    enabled?: boolean; once?: boolean; getCached?: () => T | undefined;
    timeoutMs?: number | (() => number | undefined); allowInitialNavigation?: () => boolean;
  } = {},
) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { key } = useRoute();
  const { acknowledgedDeletionRoute, backgroundLocked, isBackgroundLocked } = useContext(RecipeOperationContext);
  const registerGuard = useContext(RecipeTabGuardContext);
  const blocked = useRef(enabled);
  const completed = useRef(false);
  const tabGuard = useCallback(() => blocked.current && !allowInitialNavigation?.(), [allowInitialNavigation]);
  const onStart = useCallback(() => {
    blocked.current = true;
    registerGuard(tabGuard, 'read');
  }, [registerGuard, tabGuard]);
  const acceptRecipe = useCallback((value: T) => {
    accept(value);
    completed.current = true;
  }, [accept]);
  const { status: roundStatus, roundId, start, invalidate, getGeneration, reuse } = useReadRound({
    load, accept: acceptRecipe, initiallyLoading: enabled && getCached?.() === undefined, onStart, timeoutMs,
  });
  const status = roundStatus === 'idle' ? 'ready' : roundStatus;

  const read = useCallback(async (supersede = false) => {
    if (navigation.isFocused()) await start({ supersede });
  }, [navigation, start]);

  useLayoutEffect(() => {
    if (!enabled) return;
    function focus() {
      if (!navigation.isFocused()) return;
      const cached = getCached?.();
      if (cached !== undefined) {
        reuse(cached);
        return;
      }
      if (!once || !completed.current) void read();
    }
    function releaseReadGuard() {
      blocked.current = true;
      registerGuard(tabGuard, 'release-read');
    }
    const removeFocus = navigation.addListener('focus', focus);
    const removeBlur = navigation.addListener('blur', () => {
      if (allowInitialNavigation?.()) return;
      invalidate(getCached?.() === undefined && (!once || !completed.current));
      releaseReadGuard();
    });
    focus();
    return () => {
      removeFocus();
      removeBlur();
      invalidate();
      releaseReadGuard();
    };
  }, [allowInitialNavigation, enabled, getCached, invalidate, navigation, once, read, registerGuard, reuse, tabGuard]);

  useLayoutEffect(() => {
    if (roundStatus === 'failed' && allowInitialNavigation?.()) {
      registerGuard(tabGuard, 'release-read');
    }
    if (roundStatus !== 'ready' || roundId !== getGeneration()) return;
    blocked.current = false;
    registerGuard(tabGuard, 'release-read');
  }, [allowInitialNavigation, getGeneration, registerGuard, roundId, roundStatus, tabGuard]);

  const allowNavigation = allowInitialNavigation?.() === true;
  usePreventRemove(focused && acknowledgedDeletionRoute !== key &&
    (backgroundLocked || (enabled && status !== 'ready' && !allowNavigation)));

  useLayoutEffect(() => {
    if (!focused || status !== 'failed' || allowNavigation) return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [allowNavigation, focused, navigation, status]);

  const isPageReady = useCallback(() => !blocked.current && navigation.isFocused(), [navigation]);
  const canInteract = useCallback(() => isPageReady() && !isBackgroundLocked(), [isBackgroundLocked, isPageReady]);
  return { status, read, canInteract, isPageReady, getReadGeneration: getGeneration };
}
