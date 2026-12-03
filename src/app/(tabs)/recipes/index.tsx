import { Image } from 'expo-image';
import { router, useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { changeRecipeDeletion, listRecipes } from '@/services/mock-recipes';
import type { RecipeDeletionOperation, RecipeIndexEntry } from '@/types/recipe';
import { showAlert } from '@/utils/alert';

export default function RecipesIndex() {
  const userId = useAuth().session?.user.id;
  return userId ? <RecipeList key={userId} userId={userId} /> : null;
}

function RecipeList({ userId }: { userId: string }) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { copyDestination, setCopyDestination } = useContext(RecipeEditSnapshot);
  const [recipes, setRecipes] = useState<RecipeIndexEntry[]>([]);
  const load = useCallback(() => listRecipes(userId), [userId]);
  const { status, read, canInteract, getReadGeneration } = useRecipePageRead(load, setRecipes);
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
  const writeResponses = useRef(0);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [scrolled, setScrolled] = useState(false);

  async function changeDeletion(operation: RecipeDeletionOperation, retried = false) {
    if (!active.current || pending.current.has(operation.id)) return;
    pending.current.add(operation.id);
    const readAtStart = getReadGeneration();
    const startedReady = canInteract();
    const writesAtStart = writeResponses.current;
    const deleting = operation.kind === 'delete';
    let result: RecipeIndexEntry[] | null;
    try {
      result = await changeRecipeDeletion(userId, operation);
    } catch {
      pending.current.delete(operation.id);
      if (active.current) {
        notify(deleting ? '刪除失敗' : '復原失敗', retried ? undefined : {
          label: '重試',
          onPress: () => { void changeDeletion(operation, true); },
        });
      }
      return;
    }
    pending.current.delete(operation.id);
    if (!active.current) return;

    if (result) {
      const noOtherWriteResponse = writesAtStart === writeResponses.current;
      writeResponses.current++;
      if (startedReady && canInteract() && readAtStart === getReadGeneration() && noOtherWriteResponse) {
        setRecipes(result);
      } else if (navigation.isFocused()) {
        // Invalidate any in-flight read before confirming the current list.
        void read(true);
      }
    } else if (navigation.isFocused()) {
      void read();
    }
    if (result && deleting) {
      notify('已刪除配方', {
        label: '復原',
        cancelLabel: '確定',
        onPress: () => {
          void changeDeletion({ ...operation, key: `restore:${operation.key}`, kind: 'restore', revision: operation.revision + 1 });
        },
      });
    }
  }

  function confirmDelete(recipe: RecipeIndexEntry) {
    if (!active.current || !canInteract() || pending.current.has(recipe.id)) return;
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
        if (!finish() || !canInteract()) return;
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
        rightIconDisabled={status !== 'ready'}
        onRightIconPress={() => { if (canInteract()) router.push('/recipes/add'); }}
      />
      {status === 'loading' ? (
        <View style={styles.list}>
          <RecipeSkeleton page="index" />
        </View>
      ) : recipes.length === 0 ? (
        <Image source={require('../../../../assets/images/recipes/empty.png')} style={styles.empty} contentFit="contain" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
          scrollEventThrottle={16}>
          <ListGroup items={recipes.map((recipe) => ({
            id: recipe.id,
            label: recipe.name,
            onDelete: () => confirmDelete(recipe),
            rightIcon: 'chevron-right',
            onPress: () => { if (canInteract()) router.push({ pathname: '/recipes/[id]', params: { id: recipe.id } }); },
          }))} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  empty: { alignSelf: 'center', width: '100%', maxWidth: 304, aspectRatio: 1, marginTop: LayoutSpacing.md },
  list: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: LayoutSpacing.lg,
    paddingVertical: LayoutSpacing.md,
  },
});
