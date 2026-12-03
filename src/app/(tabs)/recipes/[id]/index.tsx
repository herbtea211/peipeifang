import { router, useLocalSearchParams, useNavigation, useRoute } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { ThemedText } from '@/components/themed-text';
import { Input } from '@/components/ui/input';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth, Typography } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { getRecipe, updateLatestQuantity } from '@/services/mock-recipes';
import type { Recipe, RecipeReadResult } from '@/types/recipe';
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
  const current = useRef<{ recipe: Recipe | null; input: string; baseline: number | null }>({
    recipe: null, input: '', baseline: null,
  });
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [input, setInput] = useState('');
  const [invalidMessage, setInvalidMessage] = useState<string>();
  const [scrolled, setScrolled] = useState(false);

  const goBack = useCallback(() => router.dismissTo('/recipes'), []);

  const load = useCallback(() => getRecipe(userId, id), [userId, id]);
  const accept = useCallback((result: RecipeReadResult) => {
    if (result.status !== 'found') {
      const wasLoaded = current.current.recipe !== null;
      current.current = { recipe: null, input: '', baseline: null };
      setRecipe(null);
      setInvalidMessage(result.status === 'deleted' && wasLoaded ? '此配方已被刪除' : '無法開啟此配方');
      return;
    }
    // Keep the existing pending-quantity semantics until R07-3 replaces blur writes.
    const quantity = result.pendingQuantity ?? result.recipe.latestQuantity;
    current.current = { recipe: result.recipe, input: String(quantity), baseline: quantity };
    setInput(String(quantity));
    setRecipe(result.recipe);
    setInvalidMessage(undefined);
  }, []);
  const { status, read, canInteract } = useRecipePageRead(load, accept);
  useEffect(() => {
    if (status !== 'ready' || !invalidMessage || !canInteract()) return;
    goBack();
    notify(invalidMessage);
  }, [canInteract, goBack, invalidMessage, notify, status]);

  useEffect(() => {
    let focused = false;
    function focus() {
      focused = true;
    }
    function blur() {
      if (!focused) return;
      focused = false;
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
      clearFocus();
      clearBlur();
      // Native stack can remove the route immediately, without emitting blur.
      // Check actual route removal, not just React cleanup or a changed dependency.
      if (focused) {
        const state = navigation.getState();
        if (state && !state.routes.some(({ key }) => key === route.key)) blur();
      }
    };
  }, [id, navigation, notify, route.key, userId]);

  if (status === 'failed') return <RecipeErrorScreen retrying={false} onRetry={() => void read()} />;

  const shownRecipe = status === 'ready' ? recipe : null;
  const quantity = parseRecipeQuantity(input);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title={shownRecipe?.name ?? '配方'}
        leftIcon="chevron-left"
        leftIconAccessibilityLabel="返回配方"
        leftIconDisabled={!shownRecipe}
        onLeftIconPress={() => { if (shownRecipe && canInteract()) goBack(); }}
        rightIcon="edit"
        rightIconDisabled={!shownRecipe}
        rightIconAccessibilityLabel="編輯配方"
        onRightIconPress={() => {
          if (!shownRecipe || !canInteract()) return;
          setSnapshot(shownRecipe);
          router.push({ pathname: '/recipes/[id]/edit', params: { id } });
        }}
        scrollY={scrolled ? 1 : 0}
      />
      {shownRecipe ? (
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
            <ThemedText style={Typography.title}>{shownRecipe.unit}</ThemedText>
          </View>
          <ListGroup items={shownRecipe.ingredients.map((item) => ({
            id: item.id,
            label: item.name,
            detail: quantity === null ? '-' : `${formatConvertedQuantity(item.quantity, shownRecipe.originalQuantity, quantity)} ${item.unit}`,
          }))} />
        </ScrollView>
      ) : (
        <View style={styles.content}>
          <RecipeSkeleton page="detail" />
        </View>
      )}
    </SafeAreaView>
  );

  function changeQuantity(value: string) {
    if (!canInteract()) return;
    current.current.input = value;
    setInput(value);
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  content: { alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth,
    padding: LayoutSpacing.lg, gap: LayoutSpacing.lg },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  quantity: { flex: 1, minWidth: 0 },
});
