import { Image } from 'expo-image';
import { router, useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeUpdateNotice } from '@/components/recipe-update-notice';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { useAuth } from '@/hooks/use-auth';
import { listRecipes } from '@/services/mock-recipes';
import type { RecipeIndexEntry } from '@/types/recipe';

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
  const [notice, setNotice] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const dismissNotice = useCallback(() => setNotice(null), []);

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
      setNotice(null);
    } catch {
      if (id !== request.current) return;
      if (background) setNotice(id);
      else setFailed(true);
    } finally {
      if (id === request.current) {
        retryingRef.current = false;
        setRetrying(false);
      }
    }
  }, [userId]);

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
          <ListGroup items={recipes.map(({ id, name }) => ({
            id,
            label: name,
            rightIcon: 'chevron-right',
            onPress: () => router.push({ pathname: '/recipes/[id]', params: { id } }),
          }))} />
        </ScrollView>
      )}
      {notice !== null && <RecipeUpdateNotice key={notice} onDismiss={dismissNotice} />}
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
