import { Image } from 'expo-image';
import { router, useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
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
  useEffect(() => {
    if (!focused || !copyDestination) return;
    const frame = requestAnimationFrame(() => {
      setCopyDestination(null);
      router.push({ pathname: '/recipes/[id]', params: { id: copyDestination } });
    });
    return () => cancelAnimationFrame(frame);
  }, [copyDestination, focused, setCopyDestination]);
  const request = useRef(0);
  const loaded = useRef(false);
  const retryingRef = useRef(false);
  const [recipes, setRecipes] = useState<RecipeIndexEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const notify = useContext(RecipeNoticeContext);
  const active = useRef(false);
  const pending = useRef(new Set<string>());
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [scrolled, setScrolled] = useState(false);

  const read = useCallback(async () => {
    const id = ++request.current;
    const background = loaded.current;
    try {
      let result: RecipeIndexEntry[];
      try {
        result = await listRecipes(userId);
      } catch (error) {
        if (!background || id !== request.current) throw error;
        result = await listRecipes(userId);
      }
      if (id !== request.current) return;
      loaded.current = true;
      setRecipes(result);
      setFailed(false);
    } catch {
      if (id !== request.current) return;
      if (background) notify('資料更新失敗');
      else setFailed(true);
    } finally {
      if (id === request.current) {
        retryingRef.current = false;
        setRetrying(false);
      }
    }
  }, [notify, userId]);

  useFocusEffect(useCallback(() => {
    void read();
    return () => {
      request.current++;
      retryingRef.current = false;
    };
  }, [read]));

  useEffect(() => {
    if (!failed) return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [failed, navigation]);

  async function changeDeletion(operation: RecipeDeletionOperation, retried = false) {
    if (!active.current || pending.current.has(operation.id)) return;
    pending.current.add(operation.id);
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
      request.current++;
      setRecipes(result);
      setFailed(false);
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
    if (!active.current || !navigation.isFocused() || pending.current.has(recipe.id)) return;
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
        if (!finish()) return;
        void changeDeletion({
          id: recipe.id,
          key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
          kind: 'delete',
          revision: recipe.deletionRevision ?? 0,
        });
      } },
    ], Platform.OS === 'android' ? { cancelable: true, onDismiss: finish } : undefined);
  }

  if (failed) {
    return (
      <RecipeErrorScreen retrying={retrying} onRetry={() => {
        if (retryingRef.current) return;
        retryingRef.current = true;
        setRetrying(true);
        void read();
      }} />
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title="配方"
        rightIcon="plus"
        rightIconAccessibilityLabel="新增配方"
        scrollY={scrolled ? 1 : 0}
        onRightIconPress={() => router.push('/recipes/add')}
      />
      {recipes === null ? (
        <View style={styles.loading}>
          <ActivityIndicator color={LightColors.primary} accessibilityLabel="讀取配方" />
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
            onPress: () => router.push({ pathname: '/recipes/[id]', params: { id: recipe.id } }),
          }))} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignSelf: 'center', width: '100%', maxWidth: 304, aspectRatio: 1, marginTop: LayoutSpacing.md },
  list: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: LayoutSpacing.lg,
    paddingVertical: LayoutSpacing.md,
  },
});
