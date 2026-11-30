import { router, useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeFields } from '@/components/recipe-fields';
import { RecipeIngredientList } from '@/components/recipe-ingredient-list';
import { RecipeIngredientSheet } from '@/components/recipe-ingredient-sheet';
import { Button } from '@/components/ui/button';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { LayoutSpacing, LightColors, MaxContentWidth } from '@/constants/theme';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useAuth } from '@/hooks/use-auth';
import { useOpenBottomSheet } from '@/hooks/use-bottom-sheet';
import { createRecipe, prepareRecipeCreate, recipeFingerprint } from '@/services/mock-recipes';
import type { IngredientDraft, RecipeDraft } from '@/types/recipe';
import { showAlert } from '@/utils/alert';
import { validRecipeDraft } from '@/utils/recipe-validation';

const initial: RecipeDraft = { name: '', quantity: '1', unit: '份', ingredients: [] };
const SAVE_TIMEOUT_MS = 5000;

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

export default function AddRecipe() {
  const userId = useAuth().session?.user.id;
  return userId ? <AddForm key={userId} userId={userId} /> : null;
}

function AddForm({ userId }: { userId: string }) {
  const navigation = useNavigation();
  const openSheet = useOpenBottomSheet();
  const registerTabGuard = useContext(RecipeTabGuardContext);
  const mounted = useRef(true);
  const pending = useRef(false);
  const confirmingLeave = useRef(false);
  const sheetClose = useRef<(() => void) | null>(null);
  const operation = useRef<{ key: string; fingerprint: string; approvedName?: string } | null>(null);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [departing, setDeparting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const dirty = draft.name !== initial.name || draft.quantity !== initial.quantity ||
    draft.unit !== initial.unit || draft.ingredients.length > 0;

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
      router.dismissTo('/recipes');
      next();
    }));
    return () => registerTabGuard(null);
  }, [disablePrevention, guardLeave, registerTabGuard]));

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
    if (pending.current || dragging || sheetClose.current || !validRecipeDraft(draft)) return;
    pending.current = true;
    setSaving(true);
    Keyboard.dismiss();
    const fingerprint = recipeFingerprint(draft);
    if (!operation.current || operation.current.fingerprint !== fingerprint) {
      operation.current = { key: newId(), fingerprint };
    }
    const attempt = operation.current;
    const start = Date.now();

    try {
      const prepared = await runWithTimeout(
        () => prepareRecipeCreate(userId, attempt.key, draft),
        SAVE_TIMEOUT_MS,
      );
      const remaining = SAVE_TIMEOUT_MS - (Date.now() - start);
      if (!mounted.current) return;
      if (!prepared.completed) {
        if (prepared.name !== draft.name.trim() && attempt.approvedName !== prepared.name) {
          if (!await confirmDuplicate(prepared.name) || !mounted.current) return;
          attempt.approvedName = prepared.name;
        }
        await runWithTimeout(
          () => createRecipe(userId, attempt.key, draft, prepared.name),
          remaining,
        );
      }
      if (!mounted.current) return;
      setDeparting(true);
      disablePrevention();
      router.dismissTo('/recipes');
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
        title="新增配方"
        leftIcon="chevron-left"
        leftIconAccessibilityLabel="返回配方"
        leftIconDisabled={saving}
        onLeftIconPress={() => router.canGoBack() ? router.back() : router.replace('/recipes')}
        rightIcon="check"
        rightIconAccessibilityLabel="儲存配方"
        rightIconDisabled={saving || dragging || !validRecipeDraft(draft)}
        rightLoading={saving}
        onRightIconPress={() => void save()}
      />
      <ScrollView
        scrollEnabled={!dragging && !saving}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <RecipeFields fields={draft} disabled={saving} onChange={(fields) => {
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
