import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeForm } from '@/components/recipe-form';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { getRecipe } from '@/services/mock-recipes';
import type { Recipe, RecipeReadResult } from '@/types/recipe';

export default function RecipeEdit() {
  const userId = useAuth().session?.user.id;
  const { id } = useLocalSearchParams<{ id: string }>();
  return userId && id ? <EditRoute key={JSON.stringify([userId, id])} id={id} userId={userId} /> : null;
}

function EditRoute({ id, userId }: { id: string; userId: string }) {
  const { snapshot, setSnapshot } = useContext(RecipeEditSnapshot);
  const [handOff] = useState(() => snapshot?.id === id && snapshot.userId === userId ? snapshot : null);
  const [recipe, setRecipe] = useState<Recipe | null>(handOff);
  const notify = useContext(RecipeNoticeContext);
  const load = useCallback(() => getRecipe(userId, id), [id, userId]);
  const accept = useCallback((result: RecipeReadResult) => {
    if (result.status === 'found') setRecipe(result.recipe);
  }, []);
  const { status, read, canInteract } = useRecipePageRead(load, accept, { enabled: !handOff, once: true });

  useEffect(() => {
    if (handOff) setSnapshot((current) => current === handOff ? null : current);
  }, [handOff, setSnapshot]);

  useEffect(() => {
    if (status !== 'ready' || recipe || !canInteract()) return;
    router.dismissTo('/recipes');
    notify('無法開啟此配方');
  }, [canInteract, notify, recipe, status]);

  if (status === 'ready' && recipe) return <RecipeForm userId={userId} recipe={recipe} />;
  if (status === 'failed') return <RecipeErrorScreen retrying={false} onRetry={() => void read()} />;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar title="編輯" leftIcon="x" leftIconAccessibilityLabel="返回配方"
        rightIcon="check" rightIconAccessibilityLabel="儲存配方" leftIconDisabled rightIconDisabled />
      <View style={styles.content}>
        <RecipeSkeleton page="edit" />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  content: { width: '100%', alignSelf: 'center', maxWidth: MaxContentWidth, paddingHorizontal: LayoutSpacing.lg },
});
