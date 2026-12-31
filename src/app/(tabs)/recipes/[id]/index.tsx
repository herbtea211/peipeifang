import { router, useFocusEffect, useIsFocused, useLocalSearchParams, useNavigation, usePreventRemove, useRoute,
  type NavigationAction, type NavigationState } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { formatRecipeYieldUnit } from '@/constants/recipe-units';
import { LayoutSpacing, LightColors, MaxContentWidth, Typography } from '@/constants/theme';
import { RecipeDetailHandoffContext, useRecipeDetailDestination, type RecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { useRecipeData } from '@/hooks/recipe-data-context';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useAuth } from '@/hooks/use-auth';
import { useRecipePageRead } from '@/hooks/use-recipe-page-read';
import { createRecipeQuantityOperation, getRecipe } from '@/services/mock-recipes';
import { resolveRecipeQuantityDeparture, type RecipeQuantityDepartureResult } from '@/services/recipe-quantity-result';
import type { Recipe, RecipeReadResult } from '@/types/recipe';
import { showNativeResultConfirmation } from '@/utils/alert';
import { formatConvertedQuantity } from '@/utils/recipe-conversion';
import { canEnterRecipeQuantity, parseRecipeQuantity } from '@/utils/recipe-validation';

const recipeIndex = { name: 'index' };
const purchaseTab = { name: 'purchase' };
const confirmLabel = '重新確認結果';

type DepartureActions =
  | { kind: 'confirm'; confirm: () => void; close: () => void }
  | { kind: 'retry-or-discard'; retry: () => void; discard: () => void };

type DeparturePhase = { kind: 'idle' | 'writing' | 'departing' } | DepartureActions;

type RouteTarget = { name: string; params?: object; state?: { index?: number; routes: readonly RouteTarget[] } };

function focusedDestination(route: RouteTarget | undefined): RecipeDetailDestination | undefined {
  if (!route) return;
  const child = route.state?.routes[route.state.index ?? route.state.routes.length - 1];
  if (child) return focusedDestination(child);
  const { name, params } = route;
  const id = params && 'id' in params && typeof params.id === 'string' ? params.id : undefined;
  return { name, id };
}

function removalDestination(state: NavigationState | undefined, action: NavigationAction) {
  const payload = action.payload;
  switch (action.type) {
    case 'GO_BACK':
      return state && focusedDestination(state.routes[state.index - 1]);
    case 'POP':
      return state && payload && 'count' in payload && typeof payload.count === 'number'
        ? focusedDestination(state.routes[Math.max(0, state.index - payload.count)]) : undefined;
    case 'POP_TO_TOP':
      return focusedDestination(state?.routes[0]);
    case 'RESET': {
      const reset = action.payload as RouteTarget['state'];
      return reset?.routes && focusedDestination(reset.routes[reset.index ?? reset.routes.length - 1]);
    }
    case 'POP_TO':
    case 'REPLACE':
    case 'NAVIGATE':
      return payload && 'name' in payload && typeof payload.name === 'string'
        ? focusedDestination(payload as RouteTarget) : undefined;
  }
}

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useAuth().session?.user.id;
  return userId && id ? <Detail key={JSON.stringify([userId, id])} userId={userId} id={id} /> : null;
}

function Detail({ userId, id }: { userId: string; id: string }) {
  const { readCachedRecipes, replaceRecipes } = useRecipeData();
  const getCached = useCallback((): RecipeReadResult | undefined => {
    const cached = readCachedRecipes()?.find((recipe) => recipe.id === id);
    if (cached) return { status: 'found', recipe: cached };
  }, [id, readCachedRecipes]);
  const [initialRecipe] = useState(() => readCachedRecipes()?.find((recipe) => recipe.id === id) ?? null);
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { key } = useRoute();
  const notify = useContext(RecipeNoticeContext);
  const registerGuard = useContext(RecipeTabGuardContext);
  const { begin, retarget } = useContext(RecipeDetailHandoffContext);
  const { acknowledgedDeletionRoute, acquire, backgroundLocked } = useContext(RecipeOperationContext);
  const current = useRef<{ recipe: Recipe | null; input: string; baseline: number | null }>({
    recipe: initialRecipe, input: initialRecipe ? String(initialRecipe.latestQuantity) : '',
    baseline: initialRecipe?.latestQuantity ?? null,
  });
  const [recipe, setRecipe] = useState(initialRecipe);
  const [input, setInput] = useState(() => initialRecipe ? String(initialRecipe.latestQuantity) : '');
  const [invalidMessage, setInvalidMessage] = useState<string>();
  const [scrolled, setScrolled] = useState(false);
  const [phase, setPhase] = useState<DeparturePhase>({ kind: 'idle' });
  const leaving = useRef<symbol | null>(null);
  const lease = useRef<(() => void) | undefined>(undefined);
  const pending = useRef<DepartureActions | null>(null);
  const operationGuard = useCallback(() => true, []);
  const invalidateDeparture = useCallback(() => {
    leaving.current = null;
    if (pending.current?.kind === 'confirm') pending.current.close();
    pending.current = null;
    registerGuard(operationGuard, 'release-read');
    lease.current?.();
    lease.current = undefined;
  }, [operationGuard, registerGuard]);

  useLayoutEffect(() => invalidateDeparture, [invalidateDeparture]);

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
    const quantity = result.recipe.latestQuantity;
    current.current = { recipe: result.recipe, input: String(quantity), baseline: quantity };
    setInput(String(quantity));
    setRecipe(result.recipe);
    setInvalidMessage(undefined);
  }, []);
  const { status, read, canInteract } = useRecipePageRead(load, accept, { getCached });
  useRecipeDetailDestination(() => !!recipe && canInteract());
  useEffect(() => {
    if (status !== 'ready' || !invalidMessage || !canInteract()) return;
    replaceRecipes(null);
    retarget({ name: '[id]/index', id }, recipeIndex);
    goBack();
    notify(invalidMessage);
  }, [canInteract, goBack, id, invalidMessage, notify, replaceRecipes, retarget, status]);

  const requestLeave = useCallback((destination: RecipeDetailDestination | undefined, proceed: () => void) => {
    if (leaving.current || !canInteract()) return;
    const { recipe: latest, input: value, baseline } = current.current;
    if (!latest || baseline === null) return;
    const originalQuantity = baseline;
    const quantity = parseRecipeQuantity(value);
    const attempt = Symbol();
    leaving.current = attempt;

    function depart(saved: number) {
      current.current.baseline = saved;
      current.current.input = String(saved);
      setInput(String(saved));
      setPhase({ kind: 'departing' });
      proceed();
    }

    if (quantity === null || quantity === baseline) {
      depart(baseline);
      return;
    }

    const finish = acquire();
    if (!finish) {
      leaving.current = null;
      return;
    }
    lease.current = finish;
    registerGuard(operationGuard, 'read');
    setPhase({ kind: 'writing' });
    Keyboard.dismiss();
    const operation = createRecipeQuantityOperation(id, latest.unit, quantity, latest.quantityRevision ?? 0);
    const isCurrent = () => leaving.current === attempt && navigation.isFocused();
    const resolution = resolveRecipeQuantityDeparture(userId, operation, isCurrent);

    function advance(actions: DepartureActions, next: typeof resolution.confirm) {
      if (!isCurrent() || pending.current !== actions) return;
      pending.current = null;
      if (actions.kind === 'confirm') actions.close();
      setPhase({ kind: 'writing' });
      void next()?.then(handle);
    }

    function offerConfirmation() {
      let closeNative: (() => void) | undefined;
      let presenting = false;
      const canConfirm = () => isCurrent() && pending.current === actions;
      const confirm = () => advance(actions, resolution.confirm);
      const actions: DepartureActions = {
        kind: 'confirm',
        close: () => closeNative?.(),
        confirm: () => {
          if (!canConfirm() || presenting) return;
          if (Platform.OS !== 'web') {
            confirm();
            return;
          }
          presenting = true;
          let accepted = false;
          try {
            accepted = window.confirm('尚未確認操作結果\n\n' + confirmLabel);
          } catch {
            // A host that suppresses Confirm still exposes the fixed confirmation button.
          } finally {
            presenting = false;
          }
          if (!canConfirm()) return;
          if (accepted) confirm();
          else setPhase(actions);
        },
      };
      pending.current = actions;
      if (Platform.OS === 'web') {
        actions.confirm();
      } else {
        setPhase(actions);
        closeNative = showNativeResultConfirmation(canConfirm, confirm);
      }
    }

    function handle(result: RecipeQuantityDepartureResult | undefined) {
      if (!isCurrent() || !result) return;
      if (result === 'unknown') {
        offerConfirmation();
      } else if (result === 'retry-or-discard') {
        const actions: DepartureActions = {
          kind: 'retry-or-discard',
          retry: () => advance(actions, resolution.retry),
          discard: () => {
            if (!isCurrent() || pending.current !== actions) return;
            pending.current = null;
            handle(resolution.discard());
          },
        };
        pending.current = actions;
        setPhase(actions);
      } else {
        // A quantity receipt can prove historical success without describing the current recipe.
        if (result === 'saved') replaceRecipes(null);
        if (destination) {
          begin(destination, finish);
          lease.current = undefined;
        }
        registerGuard(operationGuard, 'release-read');
        depart(result === 'saved' ? operation.quantity : originalQuantity);
      }
    }

    void resolution.initial.then(handle);
  }, [acquire, begin, canInteract, id, navigation, operationGuard, registerGuard, replaceRecipes, userId]);

  const quantity = parseRecipeQuantity(input);
  const dirty = recipe !== null && input !== String(recipe.latestQuantity);
  const disablePrevention = usePreventRemove(
    focused && acknowledgedDeletionRoute !== key && phase.kind !== 'departing' && (phase.kind !== 'idle' || dirty),
    ({ data, repeat }) => requestLeave(removalDestination(navigation.getState(), data.action), repeat),
  );

  useFocusEffect(useCallback(() => {
    setPhase({ kind: 'idle' });
    return invalidateDeparture;
  }, [invalidateDeparture]));
  useFocusEffect(useCallback(() => {
    const guard = (next: () => void) => {
      if (current.current.recipe) {
        requestLeave(purchaseTab, () => {
          disablePrevention();
          next();
        });
        return true;
      }
      return leaving.current !== null;
    };
    registerGuard(guard);
    return () => registerGuard(guard, 'release');
  }, [disablePrevention, registerGuard, requestLeave]));

  if (status === 'failed') return <RecipeErrorScreen retrying={false} onRetry={() => void read()} />;

  const shownRecipe = status === 'ready' ? recipe : null;
  const busy = phase.kind !== 'idle' || backgroundLocked;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title={shownRecipe?.name ?? '配方'}
        leftIcon="chevron-left"
        leftIconAccessibilityLabel="返回配方"
        leftIconDisabled={!shownRecipe || busy}
        onLeftIconPress={() => requestLeave(recipeIndex, () => { disablePrevention(); goBack(); })}
        rightIcon="edit"
        rightIconDisabled={!shownRecipe || busy}
        rightIconAccessibilityLabel="編輯配方"
        onRightIconPress={() => requestLeave({ name: '[id]/edit', id }, () => {
          disablePrevention();
          router.push({ pathname: '/recipes/[id]/edit', params: { id } });
        })}
        scrollY={scrolled ? 1 : 0}
      />
      {phase.kind === 'confirm' && (
        <View style={styles.actions}>
          <Button level="secondary" label={confirmLabel} showRightIcon={false} onPress={phase.confirm} />
        </View>
      )}
      {phase.kind === 'retry-or-discard' && (
        <View style={styles.actions}>
          <Button level="secondary" label="重試" showRightIcon={false} onPress={phase.retry} />
          <Button level="secondary" label="放棄儲存" showRightIcon={false} onPress={phase.discard} />
        </View>
      )}
      {shownRecipe ? (
        <ScrollView
          scrollEnabled={!busy}
          keyboardShouldPersistTaps="handled"
          onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}>
          <View style={styles.quantityRow}>
            <View style={styles.quantity}>
              <Input
                value={input}
                disabled={busy}
                keyboardType="decimal-pad"
                accessibilityLabel="製成數量"
                rightIcon="x"
                rightIconAccessibilityLabel="清除製成數量"
                onChangeText={changeQuantity}
                onRightIconPress={() => changeQuantity('')}
              />
            </View>
            <ThemedText style={Typography.title}>{formatRecipeYieldUnit(shownRecipe.unit)}</ThemedText>
          </View>
          {phase.kind === 'writing' && <ActivityIndicator accessibilityLabel="儲存製成數量" color={LightColors.primary} />}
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
    if (leaving.current || !canInteract() || !canEnterRecipeQuantity(value)) return;
    current.current.input = value;
    setInput(value);
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  content: { alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth,
    padding: LayoutSpacing.lg, gap: LayoutSpacing.lg },
  actions: { alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth, flexDirection: 'row',
    flexWrap: 'wrap', paddingHorizontal: LayoutSpacing.lg, gap: LayoutSpacing.sm },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: LayoutSpacing.lg },
  quantity: { flex: 1, minWidth: 0 },
});
