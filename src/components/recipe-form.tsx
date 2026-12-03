import { router, useFocusEffect, useNavigation, usePreventRemove, type NativeStackNavigationProp } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeFields } from '@/components/recipe-fields';
import { RecipeIngredientList } from '@/components/recipe-ingredient-list';
import { RecipeIngredientSheet } from '@/components/recipe-ingredient-sheet';
import { Button } from '@/components/ui/button';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { API_TIMEOUT_MS } from '@/constants/api';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useOpenBottomSheet } from '@/hooks/use-bottom-sheet';
import { createRecipe, prepareRecipeCreate, prepareRecipeUpdate, recipeFingerprint, updateRecipe } from '@/services/mock-recipes';
import type { IngredientDraft, Recipe, RecipeDraft } from '@/types/recipe';
import { showAlert } from '@/utils/alert';
import { validRecipeDraft } from '@/utils/recipe-validation';

const emptyDraft: RecipeDraft = { name: '', quantity: '1', unit: '份', ingredients: [] };

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function runWithTimeout<T>(run: () => Promise<T>, remaining: number): Promise<T> {
  if (remaining <= 0) throw new Error('Recipe save timed out');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Recipe save timed out')), remaining);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function confirmDuplicate(name: string) {
  return new Promise<boolean>((resolve) => {
    showAlert('已有相同名稱', `是否以「${name}」儲存？`, [
      { text: '取消', style: 'cancel', onPress: () => resolve(false) },
      { text: '儲存', onPress: () => resolve(true) },
    ]);
  });
}

function initialDraft(recipe?: Recipe): RecipeDraft {
  if (!recipe) return emptyDraft;
  return {
    name: recipe.name,
    quantity: String(recipe.originalQuantity),
    unit: recipe.unit,
    ingredients: recipe.ingredients.map(({ id, name, quantity, unit }) => ({
      id, name, quantity: String(quantity), unit,
    })),
  };
}

function confirmSaveAs() {
  return new Promise<boolean>((resolve) => {
    showAlert('此配方已被刪除，是否另存為新配方？', undefined, [
      { text: '取消', style: 'cancel', onPress: () => resolve(false) },
      { text: '另存', onPress: () => resolve(true) },
    ]);
  });
}

export function RecipeForm({ userId, recipe }: { userId: string; recipe?: Recipe }) {
  const recipeId = recipe?.id;
  const navigation = useNavigation<NativeStackNavigationProp<{
    index: undefined; '[id]/index': { id: string };
  }>>();
  const openSheet = useOpenBottomSheet();
  const { setCopyDestination } = useContext(RecipeEditSnapshot);
  const registerTabGuard = useContext(RecipeTabGuardContext);
  const mounted = useRef(true);
  const pending = useRef(false);
  const confirmingLeave = useRef(false);
  const sheetClose = useRef<(() => void) | null>(null);
  const operation = useRef<{ key: string; fingerprint: string; approvedName?: string; copy?: { key: string; approvedName?: string } } | null>(null);
  const [initial] = useState(() => initialDraft(recipe));
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [departing, setDeparting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const valid = validRecipeDraft(draft, recipe?.name);
  const fingerprint = recipeFingerprint(draft);
  const dirty = recipeId ? fingerprint !== recipeFingerprint(initial) :
    draft.name !== initial.name || draft.quantity !== initial.quantity ||
    draft.unit !== initial.unit || draft.ingredients.length > 0;
  const returnToRecipe = useCallback(() => {
    if (recipeId) router.dismissTo({ pathname: '/recipes/[id]', params: { id: recipeId } });
    else router.dismissTo('/recipes');
  }, [recipeId]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (sheetClose.current) openSheet(null);
      sheetClose.current = null;
    };
  }, [openSheet]);

  const guardLeave = useCallback((proceed: () => void) => {
    if (pending.current || confirmingLeave.current || failed) return true;
    if (sheetClose.current) {
      sheetClose.current();
      return true;
    }
    if (!dirty) return false;
    confirmingLeave.current = true;
    showAlert('捨棄配方變更？', undefined, [
      { text: '取消', style: 'cancel', onPress: () => { confirmingLeave.current = false; } },
      { text: '捨棄', style: 'destructive', onPress: () => {
        confirmingLeave.current = false;
        setDeparting(true);
        proceed();
      } },
    ]);
    return true;
  }, [dirty, failed]);

  const disablePrevention = usePreventRemove(
    !departing && (dirty || saving || sheetOpen || failed),
    ({ repeat }) => {
      if (!guardLeave(repeat)) repeat();
    },
  );

  useFocusEffect(useCallback(() => {
    registerTabGuard((next) => guardLeave(() => {
      disablePrevention();
      returnToRecipe();
      next();
    }));
    return () => registerTabGuard(null);
  }, [disablePrevention, guardLeave, registerTabGuard, returnToRecipe]));

  useEffect(() => {
    if (!failed) return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [failed, navigation]);

  function ingredientSheet(existing?: IngredientDraft) {
    if (pending.current || sheetClose.current) return;
    Keyboard.dismiss();
    const close = () => {
      sheetClose.current = null;
      setSheetOpen(false);
      openSheet(null);
    };
    sheetClose.current = close;
    setSheetOpen(true);
    openSheet(
      <RecipeIngredientSheet
        initial={existing ?? { id: newId(), name: '', quantity: '1', unit: 'g' }}
        editing={!!existing}
        close={close}
        registerClose={(request) => { sheetClose.current = request; }}
        confirm={(ingredient) => {
          setDraft((current) => ({
            ...current,
            ingredients: existing
              ? current.ingredients.map((item) => item.id === existing.id ? ingredient : item)
              : [...current.ingredients, ingredient],
          }));
          close();
        }}
      />,
      { customHeader: true, onRequestClose: () => sheetClose.current?.() },
    );
  }

  async function save() {
    if (pending.current || dragging || sheetClose.current || !valid || (recipeId && !dirty)) return;
    pending.current = true;
    setSaving(true);
    Keyboard.dismiss();
    if (!operation.current || operation.current.fingerprint !== fingerprint) {
      operation.current = { key: newId(), fingerprint };
    }
    const attempt = operation.current;
    let remaining = API_TIMEOUT_MS;
    async function run<T>(request: () => Promise<T>) {
      const start = Date.now();
      try {
        return await runWithTimeout(request, remaining);
      } finally {
        remaining -= Date.now() - start;
      }
    }

    try {
      let saved = false;
      let copiedId: string | undefined;
      if (recipeId && !attempt.copy) {
        const prepared = await run(() => prepareRecipeUpdate(userId, recipeId, attempt.key, draft));
        if (!mounted.current) return;
        if (prepared.status === 'ready') {
          if (prepared.name !== draft.name.trim() && attempt.approvedName !== prepared.name) {
            if (!await confirmDuplicate(prepared.name) || !mounted.current) return;
            attempt.approvedName = prepared.name;
          }
          saved = await run(() => updateRecipe(userId, recipeId, attempt.key, draft, prepared.name)) === 'saved';
        } else {
          saved = prepared.status === 'saved';
        }
      }

      if (!saved) {
        if (!mounted.current) return;
        if (recipeId && !attempt.copy) {
          if (!await confirmSaveAs()) {
            operation.current = null;
            return;
          }
          if (!mounted.current) return;
          attempt.copy = { key: newId() };
        }
        const creation = attempt.copy ?? attempt;
        const createDraft = attempt.copy ? {
          ...draft,
          ingredients: draft.ingredients.map((item, index) => ({ ...item, id: `${creation.key}-${index}` })),
        } : draft;
        const prepared = await run(() => prepareRecipeCreate(userId, creation.key, createDraft, recipeId));
        if (!mounted.current) return;
        if (!prepared.completed) {
          if (prepared.name !== createDraft.name.trim() && creation.approvedName !== prepared.name) {
            if (!await confirmDuplicate(prepared.name)) {
              if (attempt.copy) operation.current = null;
              return;
            }
            if (!mounted.current) return;
            creation.approvedName = prepared.name;
          }
          const created = await run(() => createRecipe(userId, creation.key, createDraft, prepared.name, recipeId));
          if (recipeId) copiedId = created.id;
        } else if (recipeId) {
          copiedId = prepared.completed.id;
        }
      }
      if (!mounted.current) return;
      setDeparting(true);
      disablePrevention();
      if (copiedId && Platform.OS === 'web') {
        // Let Index regain focus and register its browser history entry before pushing the copy.
        setCopyDestination(copiedId);
        router.dismissTo('/recipes');
      } else if (copiedId) {
        const state = navigation.getState();
        navigation.dispatch({
          type: 'RESET',
          target: state.key,
          payload: {
            ...state,
            stale: false,
            index: 1,
            preloadedRoutes: [],
            routes: [
              state.routes.find((route) => route.name === 'index') ?? { name: 'index' },
              { name: '[id]/index', params: { id: copiedId } },
            ],
          },
        });
      } else {
        returnToRecipe();
      }
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function moveIngredient(from: number, to: number) {
    if (from === to || pending.current) return;
    setDraft((current) => {
      const ingredients = [...current.ingredients];
      const [item] = ingredients.splice(from, 1);
      if (!item) return current;
      ingredients.splice(to, 0, item);
      return { ...current, ingredients };
    });
  }

  if (failed) return <RecipeErrorScreen retrying={false} onRetry={() => setFailed(false)} />;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title={recipeId ? '編輯' : '新增配方'}
        leftIcon={recipeId ? 'x' : 'chevron-left'}
        leftIconAccessibilityLabel="返回配方"
        leftIconDisabled={saving}
        onLeftIconPress={() => {
          if (recipeId) {
            if (!guardLeave(() => { disablePrevention(); returnToRecipe(); })) returnToRecipe();
          } else if (router.canGoBack()) router.back();
          else router.replace('/recipes');
        }}
        rightIcon="check"
        rightIconAccessibilityLabel="儲存配方"
        rightIconDisabled={saving || dragging || !valid || (!!recipeId && !dirty)}
        rightLoading={saving}
        onRightIconPress={() => void save()}
      />
      <ScrollView
        scrollEnabled={!dragging && !saving}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <RecipeFields fields={draft} originalName={recipe?.name} disabled={saving} onChange={(fields) => {
          if (!pending.current) setDraft((current) => ({ ...current, ...fields }));
        }} />
        <View style={styles.add}>
          <Button label="新增材料" disabled={saving || dragging} onPress={() => ingredientSheet()} />
        </View>
        <RecipeIngredientList
          items={draft.ingredients}
          disabled={saving}
          onDragging={setDragging}
          onEdit={(item) => ingredientSheet(item)}
          onDelete={(id) => {
            if (!pending.current) setDraft((current) => ({
              ...current, ingredients: current.ingredients.filter((item) => item.id !== id),
            }));
          }}
          onMove={moveIngredient}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  content: {
    width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingBottom: LayoutSpacing.xxl, gap: LayoutSpacing.lg,
  },
  add: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginTop: LayoutSpacing.xxl },
});
