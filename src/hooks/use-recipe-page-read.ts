import { useIsFocused, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useLayoutEffect, useRef } from 'react';

import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useReadRound } from '@/hooks/use-read-round';

export function useRecipePageRead<T>(
  load: () => Promise<T>, accept: (value: T) => void, { enabled = true, once = false } = {},
) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const registerGuard = useContext(RecipeTabGuardContext);
  const blocked = useRef(enabled);
  const completed = useRef(false);
  const tabGuard = useCallback(() => blocked.current, []);
  const onStart = useCallback(() => {
    blocked.current = true;
    registerGuard(tabGuard, 'read');
  }, [registerGuard, tabGuard]);
  const acceptRecipe = useCallback((value: T) => {
    accept(value);
    completed.current = true;
  }, [accept]);
  const { status: roundStatus, roundId, start, invalidate, getGeneration } = useReadRound({
    load, accept: acceptRecipe, initiallyLoading: enabled, onStart,
  });
  const status = roundStatus === 'idle' ? 'ready' : roundStatus;

  const read = useCallback(async (supersede = false) => {
    if (navigation.isFocused()) await start({ supersede });
  }, [navigation, start]);

  useLayoutEffect(() => {
    if (!enabled) return;
    function focus() {
      if (!once || !completed.current) void read();
    }
    function releaseReadGuard() {
      blocked.current = true;
      registerGuard(tabGuard, 'release-read');
    }
    const removeFocus = navigation.addListener('focus', focus);
    const removeBlur = navigation.addListener('blur', () => {
      invalidate(!once || !completed.current);
      releaseReadGuard();
    });
    focus();
    return () => {
      removeFocus();
      removeBlur();
      invalidate();
      releaseReadGuard();
    };
  }, [enabled, invalidate, navigation, once, read, registerGuard, tabGuard]);

  useLayoutEffect(() => {
    if (roundStatus !== 'ready' || roundId !== getGeneration()) return;
    blocked.current = false;
    registerGuard(tabGuard, 'release-read');
  }, [getGeneration, registerGuard, roundId, roundStatus, tabGuard]);

  usePreventRemove(enabled && focused && status !== 'ready');

  useLayoutEffect(() => {
    if (!focused || status !== 'failed') return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [focused, navigation, status]);

  const canInteract = useCallback(() => !blocked.current && navigation.isFocused(), [navigation]);
  return { status, read, canInteract, getReadGeneration: getGeneration };
}
