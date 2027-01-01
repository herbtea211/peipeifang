import { router, useIsFocused, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { Button } from '@/components/ui/button';
import { RecipeIndexList } from '@/components/recipe-index-list';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { useAndroidRootBack } from '@/hooks/use-android-root-back';
import { useRecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { useRecipeData } from '@/hooks/recipe-data-context';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';
import { useAuth } from '@/hooks/use-auth';
import { BottomSheetContext } from '@/hooks/use-bottom-sheet';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { useRecipeRefresh } from '@/hooks/use-recipe-refresh';
import { listCompleteRecipes, readRecipeIndexAfterDeletion } from '@/services/mock-recipes';
import { foregroundRestoreSnapshot, observeRecipeDeletion, publishRecipeDeletionNotice } from '@/services/recipe-deletion-result';
import type { RecipeDeletionOperation, RecipeIndexEntry } from '@/types/recipe';
import { showAlert, showNativeResultConfirmation } from '@/utils/alert';

type DeletionMutation = {
  operation: RecipeDeletionOperation;
  phase: 'writing' | 'success' | 'failure' | 'validate';
  retried: boolean;
  finish: () => void;
};

export default function RecipesIndex() {
  const userId = useAuth().session?.user.id;
  return userId ? <RecipeList key={userId} userId={userId} /> : null;
}

function RecipeList({ userId }: { userId: string }) {
  const focused = useIsFocused();
  const { acquire, backgroundLocked, enqueueDeletion, isSystemBackBlocked, logoutLocked, publishIndexRead,
    requestLogout } = useContext(RecipeOperationContext);
  const { copyDestination, setCopyDestination } = useContext(RecipeEditSnapshot);
  const { recipes, readCachedRecipes, replaceRecipes, addedRecipeVersion } = useRecipeData();
  const mutation = useRef<DeletionMutation | null>(null);
  const [operationState, setOperationState] = useState<'idle' | 'busy' | 'confirm' | 'reading'>('idle');
  const [completedRead, setCompletedRead] = useState<(Awaited<ReturnType<typeof readRecipeIndexAfterDeletion>> & { operation: RecipeDeletionOperation }) | null>(null);
  const pendingPrompt = useRef<(() => void) | null>(null);
  const cancelPrompt = useRef<(() => void) | null>(null);
  const load = useCallback(async () => {
    const current = mutation.current;
    if (current && current.phase !== 'writing') {
      const result = await readRecipeIndexAfterDeletion(userId, current.operation);
      return { ...result, operation: current.operation };
    }
    return { recipes: await listCompleteRecipes(userId) };
  }, [userId]);
  const getCached = useCallback(() => {
    if (mutation.current) return;
    const cached = readCachedRecipes();
    if (cached !== null) return { recipes: cached };
  }, [readCachedRecipes]);
  const allowInitialNavigation = useCallback(() => !mutation.current && readCachedRecipes() === null, [readCachedRecipes]);
  const readTimeout = useCallback(() => mutation.current ? undefined : 3000, []);
  const accept = useCallback((result: Awaited<ReturnType<typeof load>>) => {
    publishIndexRead(() => {
      replaceRecipes(result.recipes);
      if ('operation' in result && result.operation) setCompletedRead(result);
    });
  }, [publishIndexRead, replaceRecipes]);
  const { status, read, canInteract, isPageReady, getReadGeneration } = useRecipePageRead(load, accept, {
    getCached, timeoutMs: readTimeout, allowInitialNavigation,
  });
  useRecipeDetailDestination(isPageReady);
  const registerGuard = useContext(RecipeTabGuardContext);
  const copyHandoff = focused && copyDestination !== null;
  const copyGuard = useCallback(() => true, []);
  usePreventRemove(copyHandoff || operationState !== 'idle');
  useLayoutEffect(() => {
    if (!copyHandoff || !canInteract()) return;
    registerGuard(copyGuard, 'read');
    return () => registerGuard(copyGuard, 'release-read');
  }, [canInteract, copyGuard, copyHandoff, registerGuard, status]);
  useEffect(() => {
    if (!focused || !canInteract() || !copyDestination) return;
    const frame = requestAnimationFrame(() => {
      if (!canInteract()) return;
      setCopyDestination(null);
      router.push({ pathname: '/recipes/[id]', params: { id: copyDestination } });
    });
    return () => cancelAnimationFrame(frame);
  }, [canInteract, copyDestination, focused, setCopyDestination, status]);
  const notify = useContext(RecipeNoticeContext);
  const sheetVisible = useContext(BottomSheetContext)?.visible;
  const loadRefresh = useCallback(() => listCompleteRecipes(userId), [userId]);
  const acceptRefresh = useCallback((value: Awaited<ReturnType<typeof loadRefresh>>) => {
    publishIndexRead(() => replaceRecipes(value));
  }, [publishIndexRead, replaceRecipes]);
  const refresh = useRecipeRefresh(loadRefresh, acceptRefresh, acquire);
  const active = useRef(false);
  const confirmingDelete = useRef<(() => void) | undefined>(undefined);
  const indexAvailable = useRef(false);
  const operationGuard = useCallback(() => true, []);
  const queueReady = useCallback(() =>
    active.current && indexAvailable.current && canInteract() && !confirmingDelete.current, [canInteract]);
  const [scrolledVersion, setScrolledVersion] = useState<number | null>(null);
  useAndroidRootBack(() => (!canInteract() && !allowInitialNavigation()) || isSystemBackBlocked() || copyHandoff ||
    operationState !== 'idle' || mutation.current !== null || confirmingDelete.current !== undefined);

  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      registerGuard(operationGuard, 'release');
      cancelPrompt.current?.();
      mutation.current?.finish();
      confirmingDelete.current?.();
      confirmingDelete.current = undefined;
    };
  }, [operationGuard, registerGuard]);

  useLayoutEffect(() => {
    indexAvailable.current = focused && !sheetVisible && !copyHandoff && canInteract();
    return () => {
      indexAvailable.current = false;
    };
  }, [backgroundLocked, canInteract, copyHandoff, focused, sheetVisible, status]);

  function finishMutation(current: DeletionMutation) {
    mutation.current = null;
    registerGuard(operationGuard, 'release');
    setOperationState('idle');
    current.finish();
  }

  function requestConfirmation(isCurrent: () => boolean) {
    return new Promise<boolean>((resolve) => {
      let closeNative: (() => void) | undefined;
      const finish = (confirmed: boolean) => {
        if (cancelPrompt.current !== cancel) return;
        closeNative?.();
        pendingPrompt.current = null;
        cancelPrompt.current = null;
        resolve(confirmed);
      };
      const cancel = () => finish(false);
      cancelPrompt.current = cancel;
      if (Platform.OS === 'web') {
        const prompt = () => {
          if (!isCurrent() || pendingPrompt.current !== prompt) return;
          let confirmed = false;
          try {
            confirmed = window.confirm('尚未確認操作結果\n\n重新確認結果');
          } catch {
            // Keep the manual confirmation action available when the host blocks dialogs.
          }
          if (confirmed) {
            setOperationState('busy');
            finish(true);
          } else {
            setOperationState('confirm');
          }
        };
        pendingPrompt.current = prompt;
        prompt();
      } else {
        const canConfirm = () => isCurrent() && cancelPrompt.current === cancel;
        const accept = () => {
          if (!canConfirm()) return;
          setOperationState('busy');
          finish(true);
        };
        pendingPrompt.current = accept;
        setOperationState('confirm');
        closeNative = showNativeResultConfirmation(canConfirm, accept);
      }
    });
  }

  function startDeletion(operation: RecipeDeletionOperation, retried: boolean, validate: boolean, finish: () => void) {
    if (!queueReady() || mutation.current) return false;
    const current: DeletionMutation = {
      operation: { ...operation }, phase: validate ? 'validate' : 'writing', retried, finish,
    };
    mutation.current = current;
    registerGuard(operationGuard);
    if (validate) {
      setOperationState('reading');
      void read(true);
    } else {
      void writeDeletion(current);
    }
    return true;
  }

  function startDirect(operation: RecipeDeletionOperation, retried: boolean) {
    if (!queueReady() || mutation.current) return;
    const finish = acquire();
    if (finish && !startDeletion(operation, retried, retried, finish)) finish();
  }

  function resumeFromNotice(operation: RecipeDeletionOperation, retried: boolean) {
    if (Platform.OS === 'android') {
      enqueueDeletion(operation, retried, (next, isRetry, finish) => startDeletion(next, isRetry, true, finish));
    } else {
      startDirect(operation, retried);
    }
  }

  async function writeDeletion(current: DeletionMutation) {
    const { operation } = current;
    current.phase = 'writing';
    setCompletedRead(null);
    setOperationState('busy');
    const originalCache = readCachedRecipes();
    const readGeneration = getReadGeneration();
    const isCurrent = () => active.current && mutation.current === current;
    const observer = observeRecipeDeletion(userId, operation, isCurrent);
    let result = await observer.initial;
    while (isCurrent() && result?.status === 'unknown') {
      if (!await requestConfirmation(isCurrent) || !isCurrent()) return;
      result = await observer.confirm();
    }
    if (!isCurrent() || !result) return;

    current.phase = result.status === 'confirmed-success' ? 'success' : 'failure';
    const snapshot = foregroundRestoreSnapshot(result, Platform.OS,
      canInteract() && originalCache !== null && originalCache === readCachedRecipes() &&
      readGeneration === getReadGeneration());
    if (snapshot) {
      // Local foreground Restore owns the queue lease until this snapshot commits.
      replaceRecipes(snapshot);
      setCompletedRead({ operation, recipes: snapshot, canOfferRestore: false, canRetry: false });
      return;
    }
    setOperationState('reading');
    void read(true);
  }

  // The read hook accepts only the latest generation. Wait for its committed ready state
  // before unlocking the Index or publishing an action from the confirmed lifecycle.
  useEffect(() => {
    const current = mutation.current;
    if (!completedRead || !current || !canInteract() || current.operation !== completedRead.operation ||
        current.phase === 'writing') return;
    const { operation, canRetry } = completedRead;
    if (current.phase === 'validate' && canRetry) {
      void writeDeletion(current);
      return;
    }
    finishMutation(current);
    if (current.phase === 'failure' || current.phase === 'success') {
      publishRecipeDeletionNotice(notify, operation, current.phase, completedRead, current.retried, resumeFromNotice);
    }
  });

  function confirmDelete(recipe: RecipeIndexEntry) {
    if (!queueReady() || mutation.current) return;
    const release = acquire();
    if (!release) return;
    confirmingDelete.current = release;
    const finish = () => {
      if (confirmingDelete.current !== release) return false;
      confirmingDelete.current = undefined;
      return active.current;
    };
    showAlert('確定刪除這個配方？', undefined, [
      { text: '取消', style: 'cancel', onPress: () => { if (finish()) release(); } },
      { text: '刪除', style: 'destructive', onPress: () => {
        if (!finish()) return;
        if (!startDeletion({
          id: recipe.id,
          key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
          kind: 'delete',
          revision: recipe.deletionRevision ?? 0,
        }, false, false, release)) release();
      } },
    ], Platform.OS === 'android' ? { cancelable: true, onDismiss: () => { if (finish()) release(); } } : undefined);
  }

  if (status === 'failed' && !allowInitialNavigation()) {
    return <RecipeErrorScreen retrying={false} onRetry={() => void read()} />;
  }

  const canUseList = operationState === 'idle' && !backgroundLocked && !logoutLocked;
  const logoutDisabled = !focused || !canUseList || !!sheetVisible || copyHandoff;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title="配方"
        leftText={Platform.OS === 'android' || Platform.OS === 'ios' ? '登出' : undefined}
        leftTextDisabled={logoutDisabled}
        onLeftTextPress={() => {
          if (!logoutDisabled && !mutation.current && !confirmingDelete.current) requestLogout(refresh.isRefreshing());
        }}
        rightIcon="plus"
        rightIconAccessibilityLabel="新增配方"
        scrollY={scrolledVersion === addedRecipeVersion ? 1 : 0}
        rightIconDisabled={status !== 'ready' || copyHandoff || !canUseList || refresh.refreshing}
        onRightIconPress={() => {
          if (!copyHandoff && !mutation.current && !refresh.isRefreshing() && canInteract()) router.push('/recipes/add');
        }}
      />
      {operationState === 'confirm' ? (
        <View style={styles.confirmation}>
          <Button label="重新確認結果" level="secondary" showRightIcon={false} onPress={() => pendingPrompt.current?.()} />
        </View>
      ) : operationState === 'busy' ? (
        <ActivityIndicator accessibilityLabel="確認操作結果中" color={LightColors.primary} />
      ) : null}
      {status === 'failed' ? (
        <RecipeErrorScreen embedded retrying={false} onRetry={() => void read()} />
      ) : status === 'loading' || copyHandoff ? (
        <View style={styles.list}>
          <RecipeSkeleton page="index" />
        </View>
      ) : (
        <RecipeIndexList
          key={addedRecipeVersion}
          scrollEnabled={canUseList}
          refreshControl={Platform.OS !== 'web' ? (
            <RefreshControl
              refreshing={refresh.refreshing}
              enabled={canUseList}
              colors={[LightColors.primary]}
              tintColor={LightColors.primary}
              onRefresh={() => {
                if (queueReady() && status === 'ready' && !mutation.current) refresh.refresh();
              }}
            />
          ) : undefined}
          onScroll={(event) => setScrolledVersion(event.nativeEvent.contentOffset.y > 0 ? addedRecipeVersion : null)}
          items={(recipes ?? []).map((recipe) => ({
              id: recipe.id,
              label: recipe.name,
              onDelete: canUseList && !refresh.refreshing ? () => confirmDelete(recipe) : undefined,
              rightIcon: 'chevron-right',
              onPress: canUseList ? () => {
                if (mutation.current || !canInteract()) return;
                refresh.cancel();
                if (canInteract() && readCachedRecipes()?.some(({ id }) => id === recipe.id)) {
                  router.push({ pathname: '/recipes/[id]', params: { id: recipe.id } });
                }
              } : undefined,
          }))}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  confirmation: { alignItems: 'center', paddingBottom: LayoutSpacing.sm },
  list: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: LayoutSpacing.lg,
    paddingVertical: LayoutSpacing.md,
  },
});
