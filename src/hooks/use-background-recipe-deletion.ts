import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { NotifyRecipe } from '@/hooks/recipe-notice-context';
import { readRecipeIndexAfterDeletion } from '@/services/mock-recipes';
import { observeRecipeDeletion, publishRecipeDeletionNotice } from '@/services/recipe-deletion-result';
import type { Recipe, RecipeDeletionOperation } from '@/types/recipe';
import { waitForApi } from '@/utils/api-wait';

export type BackgroundDeletionRecovery =
  | { kind: 'confirm' | 'retry' | 'deleted'; accept: () => void }
  | { kind: 'working' };

type OpenDeletionTarget = {
  isCurrent: () => boolean;
  returnToIndex: () => Promise<void>;
};

export function useBackgroundRecipeDeletion(userId: string, notify: NotifyRecipe, replaceRecipes: (recipes: Recipe[]) => void) {
  const active = useRef(false);
  const locked = useRef(false);
  const cancelPrompt = useRef<(() => void) | undefined>(undefined);
  const [backgroundLocked, setBackgroundLocked] = useState(false);
  const [recovery, setRecovery] = useState<BackgroundDeletionRecovery | null>(null);
  const isBackgroundLocked = useCallback(() => locked.current, []);

  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      locked.current = false;
      cancelPrompt.current?.();
    };
  }, []);

  const run = useCallback(async (
    operation: RecipeDeletionOperation, retried: boolean, finish: () => void,
    resume: (operation: RecipeDeletionOperation, retried: boolean) => void,
    openTarget?: OpenDeletionTarget,
  ) => {
    locked.current = true;
    setBackgroundLocked(true);

    function release() {
      setRecovery(null);
      locked.current = false;
      setBackgroundLocked(false);
      finish();
    }

    function request(kind: 'confirm' | 'retry' | 'deleted') {
      return new Promise<boolean>((resolve) => {
        const cancel = () => {
          if (cancelPrompt.current !== cancel) return;
          cancelPrompt.current = undefined;
          resolve(false);
        };
        cancelPrompt.current = cancel;
        setRecovery({
          kind,
          accept: () => {
            if (!active.current || cancelPrompt.current !== cancel) return;
            cancelPrompt.current = undefined;
            setRecovery({ kind: 'working' });
            resolve(true);
          },
        });
      });
    }

    async function read() {
      while (active.current) {
        const result = await waitForApi(readRecipeIndexAfterDeletion(userId, operation));
        if (!active.current) return;
        if (result.kind === 'fulfilled') return result.value;
        if (!await request('retry')) return;
      }
    }

    const before = await read();
    if (!active.current || !before) return;
    if (!before.canRetry) {
      release();
      return;
    }

    const observer = observeRecipeDeletion(userId, operation, () => active.current);
    let result = await observer.initial;
    while (active.current && result?.status === 'unknown') {
      if (!await request('confirm') || !active.current) return;
      result = await observer.confirm();
    }
    if (!active.current || !result) return;

    if (result.status === 'confirmed-failure' && openTarget?.isCurrent()) {
      release();
      notify('第二次刪除失敗');
      return;
    }
    let after = await read();
    if (!active.current || !after) return;
    if (result.status === 'confirmed-success' && after.canOfferRestore && openTarget?.isCurrent()) {
      if (!await request('deleted') || !active.current) return;
      after = await read();
      if (!active.current || !after) return;
      if (after.canOfferRestore && openTarget.isCurrent()) {
        await openTarget.returnToIndex();
        if (!active.current) return;
        // The recipe may have been restored while the destination was reading.
        const latest = await waitForApi(readRecipeIndexAfterDeletion(userId, operation));
        if (!active.current) return;
        if (latest.kind !== 'fulfilled') {
          release();
          return;
        }
        after = latest.value;
      }
    }
    replaceRecipes(after.recipes);
    release();
    publishRecipeDeletionNotice(notify, operation,
      result.status === 'confirmed-success' ? 'success' : 'failure', after, retried, resume);
  }, [notify, replaceRecipes, userId]);

  return { backgroundLocked, isBackgroundLocked, recovery, run };
}
