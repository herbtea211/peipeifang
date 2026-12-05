import { Image } from 'expo-image';
import { router, useIsFocused, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { Button } from '@/components/ui/button';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { listRecipes, readRecipeIndexAfterDeletion } from '@/services/mock-recipes';
import { observeRecipeDeletion } from '@/services/recipe-deletion-result';
import type { RecipeDeletionOperation, RecipeIndexEntry } from '@/types/recipe';
import { showAlert, showNativeResultConfirmation } from '@/utils/alert';

type DeletionMutation = {
  operation: RecipeDeletionOperation;
  phase: 'writing' | 'success' | 'failure' | 'retry';
  retried: boolean;
};

export default function RecipesIndex() {
  const userId = useAuth().session?.user.id;
  return userId ? <RecipeList key={userId} userId={userId} /> : null;
}

function RecipeList({ userId }: { userId: string }) {
  const focused = useIsFocused();
  const { copyDestination, setCopyDestination } = useContext(RecipeEditSnapshot);
  const [recipes, setRecipes] = useState<RecipeIndexEntry[]>([]);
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
    return { recipes: await listRecipes(userId) };
  }, [userId]);
  const accept = useCallback((result: Awaited<ReturnType<typeof load>>) => {
    setRecipes(result.recipes);
    if ('operation' in result && result.operation) {
      setCompletedRead(result);
    }
  }, []);
  const { status, read, canInteract } = useRecipePageRead(load, accept);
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
  const active = useRef(false);
  const pending = useRef(new Set<string>());
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (mutation.current) registerGuard(null);
      cancelPrompt.current?.();
    };
  }, [registerGuard]);

  function finishMutation() {
    mutation.current = null;
    registerGuard(null);
    setOperationState('idle');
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

  async function changeDeletion(operation: RecipeDeletionOperation, retried = false) {
    if (!active.current || !canInteract() || mutation.current || pending.current.has(operation.id)) return;
    const current: DeletionMutation = { operation, phase: retried ? 'retry' : 'writing', retried };
    mutation.current = current;
    registerGuard(() => true);
    if (retried) {
      setOperationState('reading');
      void read(true);
    } else {
      void writeDeletion(current);
    }
  }

  async function writeDeletion(current: DeletionMutation) {
    const { operation } = current;
    current.phase = 'writing';
    setCompletedRead(null);
    setOperationState('busy');
    const isCurrent = () => active.current && mutation.current === current;
    const observer = observeRecipeDeletion(userId, operation, isCurrent);
    let result = await observer.initial;
    while (isCurrent() && result?.status === 'unknown') {
      if (!await requestConfirmation(isCurrent) || !isCurrent()) return;
      result = await observer.confirm();
    }
    if (!isCurrent() || !result) return;

    current.phase = result.status === 'confirmed-success' ? 'success' : 'failure';
    setOperationState('reading');
    void read(true);
  }

  // The read hook accepts only the latest generation. Wait for its committed ready state
  // before unlocking the Index or publishing an action from the confirmed lifecycle.
  useEffect(() => {
    const current = mutation.current;
    if (!completedRead || !current || !canInteract() || current.operation !== completedRead.operation ||
        current.phase === 'writing') return;
    const { operation, canOfferRestore, canRetry } = completedRead;
    if (current.phase === 'retry' && canRetry) {
      void writeDeletion(current);
      return;
    }
    finishMutation();
    if (current.phase === 'failure') {
      notify(operation.kind === 'delete' ? '刪除失敗' : '復原失敗', !current.retried && canRetry ? {
        label: '重試',
        onPress: () => { void changeDeletion(operation, true); },
      } : undefined);
    } else if (current.phase === 'success' && canOfferRestore) {
      notify('已刪除配方', {
        label: '復原',
        cancelLabel: '確定',
        onPress: () => {
          void changeDeletion({ ...operation, key: `restore:${operation.key}`, kind: 'restore', revision: operation.revision + 1 });
        },
      });
    }
  });

  function confirmDelete(recipe: RecipeIndexEntry) {
    if (!active.current || mutation.current || !canInteract() || pending.current.has(recipe.id)) return;
    pending.current.add(recipe.id);
    let answered = false;
    const finish = () => {
      if (answered) return false;
      answered = true;
      pending.current.delete(recipe.id);
      return active.current;
    };
    showAlert('確定刪除這個配方？', undefined, [
      { text: '取消', style: 'cancel', onPress: finish },
      { text: '刪除', style: 'destructive', onPress: () => {
        if (!finish() || mutation.current || !canInteract()) return;
        void changeDeletion({
          id: recipe.id,
          key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
          kind: 'delete',
          revision: recipe.deletionRevision ?? 0,
        });
      } },
    ], Platform.OS === 'android' ? { cancelable: true, onDismiss: finish } : undefined);
  }

  if (status === 'failed') return <RecipeErrorScreen retrying={false} onRetry={() => void read()} />;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title="配方"
        rightIcon="plus"
        rightIconAccessibilityLabel="新增配方"
        scrollY={scrolled ? 1 : 0}
        rightIconDisabled={status !== 'ready' || copyHandoff || operationState !== 'idle'}
        onRightIconPress={() => { if (!copyHandoff && !mutation.current && canInteract()) router.push('/recipes/add'); }}
      />
      {operationState === 'confirm' ? (
        <View style={styles.confirmation}>
          <Button label="重新確認結果" level="secondary" showRightIcon={false} onPress={() => pendingPrompt.current?.()} />
        </View>
      ) : operationState === 'busy' ? (
        <ActivityIndicator accessibilityLabel="確認操作結果中" color={LightColors.primary} />
      ) : null}
      {status === 'loading' || copyHandoff ? (
        <View style={styles.list}>
          <RecipeSkeleton page="index" />
        </View>
      ) : recipes.length === 0 ? (
        <Image source={require('../../../../assets/images/recipes/empty.png')} style={styles.empty} contentFit="contain" />
      ) : (
        <ScrollView
          scrollEnabled={operationState === 'idle'}
          pointerEvents={operationState === 'idle' ? 'auto' : 'none'}
          contentContainerStyle={styles.list}
          onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
          scrollEventThrottle={16}>
          <ListGroup items={recipes.map((recipe) => ({
            id: recipe.id,
            label: recipe.name,
            onDelete: operationState === 'idle' ? () => confirmDelete(recipe) : undefined,
            rightIcon: 'chevron-right',
            onPress: operationState === 'idle' ? () => { if (!mutation.current && canInteract()) router.push({ pathname: '/recipes/[id]', params: { id: recipe.id } }); } : undefined,
          }))} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  confirmation: { alignItems: 'center', paddingBottom: LayoutSpacing.sm },
  empty: { alignSelf: 'center', width: '100%', maxWidth: 304, aspectRatio: 1, marginTop: LayoutSpacing.md },
  list: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: LayoutSpacing.lg,
    paddingVertical: LayoutSpacing.md,
  },
});
