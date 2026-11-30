import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeForm } from '@/components/recipe-form';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LightColors } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { getRecipe } from '@/services/mock-recipes';
import type { Recipe } from '@/types/recipe';

export default function RecipeEdit() {
  const userId = useAuth().session?.user.id;
  const { id } = useLocalSearchParams<{ id: string }>();
  return userId && id ? <EditRoute key={JSON.stringify([userId, id])} id={id} userId={userId} /> : null;
}

function EditRoute({ id, userId }: { id: string; userId: string }) {
  const { snapshot, setSnapshot } = useContext(RecipeEditSnapshot);
  const [handOff] = useState(() => snapshot?.id === id && snapshot.userId === userId ? snapshot : null);
  const [recipe, setRecipe] = useState<Recipe | null>(handOff);
  const [attempt, setAttempt] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number>();
  const notify = useContext(RecipeNoticeContext);
  const navigation = useNavigation();
  const failed = failedAttempt === attempt;

  useEffect(() => {
    if (handOff) {
      setSnapshot((current) => current === handOff ? null : current);
      return;
    }
    let active = true;
    void getRecipe(userId, id).then((result) => {
      if (!active) return;
      if (result.status === 'found') setRecipe(result.recipe);
      else {
        router.dismissTo('/recipes');
        notify('無法開啟此配方');
      }
    }, () => { if (active) setFailedAttempt(attempt); });
    return () => { active = false; };
  }, [attempt, handOff, id, notify, setSnapshot, userId]);

  useEffect(() => {
    if (!failed) return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [failed, navigation]);

  if (recipe) return <RecipeForm userId={userId} recipe={recipe} />;
  if (failed) return <RecipeErrorScreen retrying={false} onRetry={() => setAttempt((value) => value + 1)} />;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar title="編輯" leftIcon="x" leftIconAccessibilityLabel="返回配方"
        onLeftIconPress={() => router.dismissTo({ pathname: '/recipes/[id]', params: { id } })} />
      <View style={styles.center}>
        <ActivityIndicator accessibilityLabel="讀取配方" color={LightColors.primary} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
