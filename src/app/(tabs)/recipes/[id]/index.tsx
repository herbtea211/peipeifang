import { router, useLocalSearchParams, useNavigation, useRoute } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { ThemedText } from '@/components/themed-text';
import { Input } from '@/components/ui/input';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth, Typography } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { getRecipe, updateLatestQuantity } from '@/services/mock-recipes';
import type { Recipe } from '@/types/recipe';
import { formatConvertedQuantity } from '@/utils/recipe-conversion';
import { parseRecipeQuantity } from '@/utils/recipe-validation';

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useAuth().session?.user.id;
  return userId && id ? <Detail key={JSON.stringify([userId, id])} userId={userId} id={id} /> : null;
}

function Detail({ userId, id }: { userId: string; id: string }) {
  const navigation = useNavigation();
  const route = useRoute();
  const notify = useContext(RecipeNoticeContext);
  const { setSnapshot } = useContext(RecipeEditSnapshot);
  const request = useRef(0);
  const editingRevision = useRef(0);
  const current = useRef<{ recipe: Recipe | null; input: string; baseline: number | null }>({
    recipe: null, input: '', baseline: null,
  });
  const retryInProgress = useRef(false);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<'loading' | 'found' | 'failed'>('loading');
  const [retrying, setRetrying] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const goBack = useCallback(() => router.dismissTo('/recipes'), []);

  const read = useCallback(async () => {
    const entry = ++request.current;
    const revision = editingRevision.current;
    const background = current.current.recipe !== null;

    try {
      let result;
      try {
        result = await getRecipe(userId, id);
      } catch (error) {
        if (entry !== request.current || !background) throw error;
        result = await getRecipe(userId, id);
      }
      if (entry !== request.current) return;

      if (result.status !== 'found') {
        current.current = { recipe: null, input: '', baseline: null };
        setRecipe(null);
        goBack();
        notify(result.status === 'deleted' && background ? '此配方已被刪除' : '無法開啟此配方');
        return;
      }

      current.current.recipe = result.recipe;
      setRecipe(result.recipe);
      if (revision === editingRevision.current) {
        // The displayed value is the edit baseline, even if its write is still pending.
        const quantity = result.pendingQuantity ?? result.recipe.latestQuantity;
        current.current.baseline = quantity;
        current.current.input = String(quantity);
        setInput(current.current.input);
      }
      setStatus('found');
    } catch {
      if (entry !== request.current) return;
      if (background) notify('資料更新失敗');
      else setStatus('failed');
    } finally {
      if (entry === request.current) {
        retryInProgress.current = false;
        setRetrying(false);
      }
    }
  }, [goBack, id, notify, userId]);

  useEffect(() => {
    let focused = false;
    function invalidateRead() {
      request.current++;
      retryInProgress.current = false;
    }
    function focus() {
      if (focused) return;
      focused = true;
      void read();
    }
    function blur() {
      if (!focused) return;
      focused = false;
      invalidateRead();
      const { recipe: latest, input: value, baseline } = current.current;
      const quantity = parseRecipeQuantity(value);
      if (!latest || quantity === null || quantity === baseline) return;

      current.current.baseline = quantity;
      void updateLatestQuantity(userId, id, latest.unit, quantity, () => notify('單位換算未儲存'), latest.quantityRevision ?? 0);
    }
    const clearFocus = navigation.addListener('focus', focus);
    const clearBlur = navigation.addListener('blur', blur);
    if (navigation.isFocused()) focus();
    return () => {
      invalidateRead();
      clearFocus();
      clearBlur();
      // Native stack can remove the route immediately, without emitting blur.
      // Check actual route removal, not just React cleanup or a changed dependency.
      if (focused) {
        const state = navigation.getState();
        if (state && !state.routes.some(({ key }) => key === route.key)) blur();
      }
    };
  }, [id, navigation, notify, read, route.key, userId]);

  useEffect(() => {
    if (status !== 'failed') return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [navigation, status]);

  if (status === 'failed') return (
    <RecipeErrorScreen retrying={retrying} onRetry={() => {
      if (retryInProgress.current) return;
      retryInProgress.current = true;
      setRetrying(true);
      void read();
    }} />
  );

  const quantity = parseRecipeQuantity(input);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title={recipe?.name ?? '配方'}
        leftIcon="chevron-left"
        leftIconAccessibilityLabel="返回配方"
        onLeftIconPress={goBack}
        rightIcon={recipe ? 'edit' : undefined}
        rightIconAccessibilityLabel="編輯配方"
        onRightIconPress={() => {
          if (!recipe) return;
          setSnapshot(recipe);
          router.push({ pathname: '/recipes/[id]/edit', params: { id } });
        }}
        scrollY={scrolled ? 1 : 0}
      />
      {recipe ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}>
          <View style={styles.quantityRow}>
            <View style={styles.quantity}>
              <Input
                value={input}
                keyboardType="decimal-pad"
                accessibilityLabel="製成數量"
                rightIcon="x"
                rightIconAccessibilityLabel="清除製成數量"
                onChangeText={changeQuantity}
                onRightIconPress={() => changeQuantity('')}
              />
            </View>
            <ThemedText style={Typography.title}>{recipe.unit}</ThemedText>
          </View>
          <ListGroup items={recipe.ingredients.map((item) => ({
            id: item.id,
            label: item.name,
            detail: quantity === null ? '-' : `${formatConvertedQuantity(item.quantity, recipe.originalQuantity, quantity)} ${item.unit}`,
          }))} />
        </ScrollView>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator accessibilityLabel="讀取配方" color={LightColors.primary} />
        </View>
      )}
    </SafeAreaView>
  );

  function changeQuantity(value: string) {
    editingRevision.current++;
    current.current.input = value;
    setInput(value);
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth,
    padding: LayoutSpacing.lg, gap: LayoutSpacing.lg },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  quantity: { flex: 1, minWidth: 0 },
});
