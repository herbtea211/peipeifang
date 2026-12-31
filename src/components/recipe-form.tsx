import { router, useFocusEffect, useNavigation, usePreventRemove, useRoute, type NativeStackNavigationProp } from 'expo-router';
import { createRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Modal, Platform, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { RecipeErrorScreen } from '@/components/recipe-error-screen';
import { RecipeFields } from '@/components/recipe-fields';
import { RecipeIngredientList } from '@/components/recipe-ingredient-list';
import { RecipeIngredientSheet } from '@/components/recipe-ingredient-sheet';
import { Button } from '@/components/ui/button';
import { getIconSymbol, Icon } from '@/components/ui/icon';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { BorderRadius, LayoutSpacing, LightColors, MaxContentWidth, Typography } from '@/constants/theme';
import { useRecipeData } from '@/hooks/recipe-data-context';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { RecipeDetailHandoffContext } from '@/hooks/recipe-detail-handoff';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';
import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { useOpenBottomSheet } from '@/hooks/use-bottom-sheet';
import { createRecipeWithResult, getRecipe, listCompleteRecipes, prepareRecipeCreate, prepareRecipeUpdate, readRecipeResult,
  recipeFingerprint, RecipeNameChangedError, RecipeWriteNotStartedError, suggestRecipeName, updateRecipe } from '@/services/mock-recipes';
import type { IngredientDraft, Recipe, RecipeDraft, RecipeReadResult, RecipeResultOperation } from '@/types/recipe';
import { showAlert, showNativeResultConfirmation } from '@/utils/alert';
import { waitForApi } from '@/utils/api-wait';
import { validRecipeDraft } from '@/utils/recipe-validation';

type FormWriteOperation = Extract<RecipeResultOperation, { kind: 'create' | 'update' | 'save-as' }>;
type WriteResult = { status: 'saved'; id: string; freshRecipe?: Recipe } |
  { status: 'deleted' } | { status: 'refused' } | { status: 'name-conflict'; suggestedName: string };

const unknownTitle = '尚未確認操作結果';
const confirmLabel = '重新確認結果';
const emptyDraft: RecipeDraft = { name: '', quantity: '', unit: '份', ingredients: [] };

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function run<T>(request: () => Promise<T>): Promise<T> {
  const result = await waitForApi(request());
  if (result.kind === 'fulfilled') return result.value;
  if (result.kind === 'rejected') throw result.error;
  throw new Error('Recipe save timed out');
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
  const { key } = useRoute();
  const navigation = useNavigation<NativeStackNavigationProp<{
    index: undefined; '[id]/index': { id: string };
  }>>();
  const openSheet = useOpenBottomSheet();
  const { setCopyDestination } = useContext(RecipeEditSnapshot);
  const notify = useContext(RecipeNoticeContext);
  const { readCachedRecipes, replaceRecipes, upsertRecipe, markRecipeAdded } = useRecipeData();
  const { acknowledgedDeletionRoute, acquire, backgroundLocked, isBackgroundLocked } = useContext(RecipeOperationContext);
  const { begin } = useContext(RecipeDetailHandoffContext);
  const registerTabGuard = useContext(RecipeTabGuardContext);
  const mounted = useRef(true);
  const confirmWrite = useRef<(() => void) | null>(null);
  const retryRead = useRef<(() => void) | null>(null);
  const cancelWait = useRef<(() => void) | null>(null);
  const pending = useRef(false);
  const lease = useRef<(() => void) | undefined>(undefined);
  const confirmingLeave = useRef(false);
  const sheetClose = useRef<(() => void) | null>(null);
  const operation = useRef<{ key: string; fingerprint: string; approvedName?: string; copy?: { key: string; approvedName?: string } } | null>(null);
  const [initial] = useState(() => initialDraft(recipe));
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [savePresentation, setSavePresentation] = useState<'working' | 'success' | null>(null);
  const [failureNotice, setFailureNotice] = useState(0);
  useEffect(() => {
    if (!failureNotice) return;
    const timer = setTimeout(() => setFailureNotice(0), 2000);
    return () => clearTimeout(timer);
  }, [failureNotice]);
  const [confirmAvailable, setConfirmAvailable] = useState(false);
  const [destinationReadFailed, setDestinationReadFailed] = useState(false);
  const [retryingDestination, setRetryingDestination] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [departing, setDeparting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const formScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollMetrics = useRef({ offset: 0, contentHeight: 0, top: 0, height: 0, measured: false });

  function changeDragging(active: boolean) {
    draggingRef.current = active;
    setDragging(active);
    scrollMetrics.current.measured = false;
    if (!active) return;
    Keyboard.dismiss();
    measureScrollViewport();
  }

  function measureScrollViewport() {
    if (!draggingRef.current) return;
    formScroll.current?.measureInWindow((_x, y, _width, height) => {
      if (!draggingRef.current) return;
      Object.assign(scrollMetrics.current, { top: y, height, measured: true });
    });
  }

  function scrollAtEdge(y: number, elapsed: number) {
    const metrics = scrollMetrics.current;
    if (!metrics.measured) return 0;
    const edge = 56;
    const distance = y - metrics.top;
    const strength = distance < edge ? (distance - edge) / edge
      : distance > metrics.height - edge ? (distance - metrics.height + edge) / edge : 0;
    if (!strength) return 0;
    const speed = 0.65 * elapsed * Math.max(-1, Math.min(1, strength));
    const next = Math.max(0, Math.min(metrics.contentHeight - metrics.height, metrics.offset + speed));
    const delta = next - metrics.offset;
    if (delta) {
      metrics.offset = next;
      formScroll.current?.scrollTo({ y: next, animated: false });
    }
    return delta;
  }

  const valid = validRecipeDraft(draft, recipe?.name);
  const fingerprint = recipeFingerprint(draft);
  const dirty = recipeId ? fingerprint !== recipeFingerprint(initial) :
    draft.name !== initial.name || draft.quantity !== initial.quantity ||
    draft.unit !== initial.unit || draft.ingredients.length > 0;
  const returnToRecipe = useCallback(() => {
    if (recipeId) router.dismissTo({ pathname: '/recipes/[id]', params: { id: recipeId } });
    else router.dismissTo('/recipes');
  }, [recipeId]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelWait.current?.();
      confirmWrite.current = null;
      retryRead.current = null;
      if (sheetClose.current) openSheet(null);
      sheetClose.current = null;
      lease.current?.();
      lease.current = undefined;
    };
  }, [openSheet]);

  const guardLeave = useCallback((proceed: () => void) => {
    if (draggingRef.current || pending.current || isBackgroundLocked() || confirmingLeave.current || failed) return true;
    if (sheetClose.current) {
      sheetClose.current();
      return true;
    }
    if (!dirty) return false;
    confirmingLeave.current = true;
    const useAddPrompt = !recipeId;
    showAlert(useAddPrompt ? '' : '捨棄配方變更？',
      useAddPrompt ? '尚未儲存的配方內容將被捨棄' : undefined, [
      { text: useAddPrompt ? '繼續編輯' : '取消', style: 'cancel', onPress: () => { confirmingLeave.current = false; } },
      { text: useAddPrompt ? '返回' : '捨棄', style: 'destructive', onPress: () => {
        confirmingLeave.current = false;
        setDeparting(true);
        proceed();
      } },
    ]);
    return true;
  }, [dirty, failed, isBackgroundLocked, recipeId]);

  const disablePrevention = usePreventRemove(
    acknowledgedDeletionRoute !== key && !departing && (dirty || saving || backgroundLocked || sheetOpen || failed || dragging),
    ({ repeat }) => {
      if (!guardLeave(repeat)) repeat();
    },
  );

  useFocusEffect(useCallback(() => {
    const guard = (next: () => void) => guardLeave(() => {
      disablePrevention();
      returnToRecipe();
      next();
    });
    registerTabGuard(guard);
    return () => registerTabGuard(guard, 'release');
  }, [disablePrevention, guardLeave, registerTabGuard, returnToRecipe]));

  useEffect(() => {
    if (!failed && !destinationReadFailed) return;
    const tab = navigation.getParent();
    tab?.setOptions({ tabBarStyle: { display: 'none' } });
    return () => tab?.setOptions({ tabBarStyle: undefined });
  }, [destinationReadFailed, failed, navigation]);

  function ingredientSheet(existing?: IngredientDraft) {
    if (draggingRef.current || pending.current || isBackgroundLocked() || sheetClose.current) return;
    Keyboard.dismiss();
    const nameInputRef = createRef<ComponentRef<typeof TextInput>>();
    const close = () => {
      Keyboard.dismiss();
      sheetClose.current = null;
      setSheetOpen(false);
      openSheet(null);
    };
    sheetClose.current = close;
    setSheetOpen(true);
    openSheet(
      <RecipeIngredientSheet
        initial={existing ?? { id: newId(), name: '', quantity: '', unit: 'g' }}
        editing={!!existing}
        addingRecipe={!recipeId}
        nameInputRef={nameInputRef}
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
      { customHeader: true, onShow: () => nameInputRef.current?.focus(), onRequestClose: () => sheetClose.current?.() },
    );
  }

  function requestConfirmation(): Promise<boolean> {
    return new Promise((resolve) => {
      let closeNative: (() => void) | undefined;
      const finish = (confirmed: boolean) => {
        if (cancelWait.current !== cancel) return;
        closeNative?.();
        confirmWrite.current = null;
        cancelWait.current = null;
        resolve(confirmed);
      };
      const cancel = () => finish(false);
      cancelWait.current = cancel;
      if (Platform.OS === 'web') {
        const ask = () => {
          if (!mounted.current || confirmWrite.current !== ask) return;
          let confirmed = false;
          try {
            confirmed = window.confirm(unknownTitle + '\n\n' + confirmLabel);
          } catch {
            // A host that blocks the prompt can still expose the manual confirmation action.
          }
          if (confirmed) {
            setConfirmAvailable(false);
            finish(true);
          } else {
            setConfirmAvailable(true);
          }
        };
        confirmWrite.current = ask;
        ask();
      } else {
        const canConfirm = () => mounted.current && cancelWait.current === cancel;
        const accept = () => {
          if (!canConfirm()) return;
          setConfirmAvailable(false);
          finish(true);
        };
        confirmWrite.current = accept;
        setConfirmAvailable(true);
        // Let the save overlay dismiss before presenting the existing native prompt.
        requestAnimationFrame(() => {
          if (canConfirm()) closeNative = showNativeResultConfirmation(canConfirm, accept);
        });
      }
    });
  }

  async function write(
    identity: FormWriteOperation, original: Promise<WriteResult>,
  ): Promise<WriteResult | undefined> {
    const evidence: { terminal?: WriteResult; conflict?: boolean } = {};
    void original.then((result) => {
      evidence.terminal = result;
    }, (error: unknown) => {
      if (error instanceof RecipeWriteNotStartedError) evidence.terminal = { status: 'refused' };
    });

    const initialWait = await waitForApi(original);
    if (!mounted.current) return;
    if (initialWait.kind === 'fulfilled') return initialWait.value;

    function withoutLateData(terminal: WriteResult) {
      // After the initial wait, a success only establishes that the original write completed.
      return terminal.status === 'saved'
        ? { status: terminal.status, id: terminal.id } : terminal;
    }

    async function confirmResult(): Promise<WriteResult | undefined> {
      const beforeLookup = evidence.terminal;
      if (beforeLookup && beforeLookup.status !== 'refused') return withoutLateData(beforeLookup);

      // Each confirmation owns one wait window. Storage reads cannot be cancelled,
      // but a timed-out read has no path to update the evidence or advance the form.
      const checked = await waitForApi(readRecipeResult(userId, identity));
      if (!mounted.current) return;
      const terminal = evidence.terminal;
      if (checked.kind === 'fulfilled' && checked.value.status === 'confirmed-success') {
        const { recipeId } = checked.value;
        if (terminal?.status === 'deleted' || (terminal?.status === 'saved' && terminal.id !== recipeId)) {
          console.warn('Conflicting results for the same recipe operation.');
          evidence.conflict = true;
          return;
        }
        return { status: 'saved', id: recipeId };
      }
      if (terminal && (terminal.status !== 'refused' || checked.kind === 'fulfilled')) return withoutLateData(terminal);
    }

    if (initialWait.kind === 'rejected' && initialWait.error instanceof RecipeWriteNotStartedError) {
      const checked = await confirmResult();
      if (!mounted.current || checked) return checked;
    }

    while (mounted.current) {
      if (!await requestConfirmation() || !mounted.current) return;
      if (evidence.conflict) continue;
      const checked = await confirmResult();
      if (!mounted.current || checked) return checked;
    }
  }

  async function readDestination(targetId?: string): Promise<'ready' | 'invalid' | undefined> {
    const load = (): Promise<RecipeReadResult | Recipe[]> => targetId
      ? getRecipe(userId, targetId) : listCompleteRecipes(userId);

    while (mounted.current) {
      let result = await waitForApi(load());
      if (!mounted.current) return;
      if (result.kind !== 'fulfilled') result = await waitForApi(load());
      if (!mounted.current) return;
      if (result.kind === 'fulfilled') {
        if (Array.isArray(result.value)) {
          replaceRecipes(result.value);
          return 'ready';
        }
        if (result.value.status === 'found') {
          upsertRecipe(result.value.recipe);
          return 'ready';
        }
        const cached = readCachedRecipes();
        if (cached) replaceRecipes(cached.filter(({ id }) => id !== targetId));
        return 'invalid';
      }

      setDestinationReadFailed(true);
      setRetryingDestination(false);
      const retry = await new Promise<boolean>((resolve) => {
        cancelWait.current = () => resolve(false);
        retryRead.current = () => {
          retryRead.current = null;
          setRetryingDestination(true);
          resolve(true);
        };
      });
      cancelWait.current = null;
      if (!retry) return;
    }
  }

  async function save() {
    if (pending.current || confirmingLeave.current || draggingRef.current || sheetClose.current || !valid || (recipeId && !dirty)) return;
    const finish = acquire();
    if (!finish) return;
    lease.current = finish;
    pending.current = true;
    setSaving(true);
    Keyboard.dismiss();
    if (!operation.current || operation.current.fingerprint !== fingerprint) {
      operation.current = { key: newId(), fingerprint };
    }
    const attempt = operation.current;
    let handedOff = false;
    try {
      let saved = false;
      let copiedId: string | undefined;
      let freshRecipe: Recipe | undefined;
      if (recipeId && !attempt.copy) {
        const prepared = await run(() => prepareRecipeUpdate(userId, recipeId, attempt.key, draft));
        if (!mounted.current) return;
        if (prepared.status === 'ready') {
          if (prepared.name !== draft.name.trim() && attempt.approvedName !== prepared.name) {
            if (!await confirmDuplicate(prepared.name) || !mounted.current) return;
            attempt.approvedName = prepared.name;
          }
          setFailureNotice(0);
          setSavePresentation('working');
          const result = await write(
            { kind: 'update', id: recipeId, key: attempt.key, fingerprint },
            updateRecipe(userId, recipeId, attempt.key, draft, prepared.name).then((updated) => {
              if (updated.status === 'saved') return { status: 'saved', id: recipeId, freshRecipe: updated.recipe };
              if (updated.status === 'replayed') return { status: 'saved', id: recipeId };
              return { status: 'deleted' };
            }),
          );
          if (!mounted.current || !result) return;
          if (result.status === 'refused') throw new Error('Recipe update refused');
          saved = result.status === 'saved';
          if (result.status === 'saved' && readCachedRecipes() !== null) freshRecipe = result.freshRecipe;
          if (!saved) {
            setSavePresentation(null);
            if (Platform.OS !== 'web') {
              await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            }
          }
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
        const cached = recipeId ? null : readCachedRecipes();
        const requestedName = createDraft.name.trim();
        const prepared = cached === null
          ? await run(() => prepareRecipeCreate(userId, creation.key, createDraft, recipeId))
          : { name: suggestRecipeName(cached, requestedName), completed: undefined };
        if (!mounted.current) return;
        if (!prepared.completed) {
          const identity: FormWriteOperation = { key: creation.key, fingerprint: recipeFingerprint(createDraft),
            ...(recipeId ? { kind: 'save-as', sourceId: recipeId } : { kind: 'create' }) };
          let name = prepared.name;
          let needsApproval = name !== requestedName;
          while (mounted.current) {
            if (needsApproval && creation.approvedName !== name) {
              if (!await confirmDuplicate(name) || !mounted.current) {
                if (attempt.copy) operation.current = null;
                return;
              }
              creation.approvedName = name;
            }
            if (!recipeId) {
              setFailureNotice(0);
              setSavePresentation('working');
            }
            const created = await write(identity,
              createRecipeWithResult(userId, creation.key, createDraft, name, recipeId).then(
                (result) => ({
                  status: 'saved' as const, id: result.recipe.id,
                  freshRecipe: result.replayed ? undefined : result.recipe,
                }),
                (error: unknown) => {
                  if (!recipeId && error instanceof RecipeNameChangedError) {
                    return { status: 'name-conflict' as const, suggestedName: error.suggestedName };
                  }
                  throw error;
                },
              ));
            if (!mounted.current || !created) return;
            if (created.status === 'name-conflict') {
              setSavePresentation(null);
              creation.approvedName = undefined;
              name = created.suggestedName;
              needsApproval = true;
              continue;
            }
            if (created.status !== 'saved') throw new Error('Recipe create refused');
            freshRecipe = recipeId ? undefined : created.freshRecipe;
            if (recipeId) copiedId = created.id;
            break;
          }
        } else if (recipeId) {
          copiedId = prepared.completed.id;
        }
      }
      if (!mounted.current) return;
      const destination = freshRecipe ? 'ready' : await readDestination(copiedId ?? recipeId);
      if (!mounted.current || !destination) return;
      if (freshRecipe) upsertRecipe(freshRecipe);
      if (!recipeId) {
        if (destination === 'ready') markRecipeAdded();
        setSavePresentation('success');
        await new Promise<void>((resolve) => setTimeout(resolve, 500));
        if (!mounted.current) return;
        setSavePresentation(null);
      } else if (!copiedId && destination === 'ready') {
        setSavePresentation('success');
        // Give the confirmation a paint without using the Add flow's fixed delay.
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (!mounted.current) return;
        setSavePresentation(null);
      }
      setDeparting(true);
      const targetId = destination === 'invalid' ? undefined : copiedId ?? recipeId;
      begin(targetId ? { name: '[id]/index', id: targetId } : { name: 'index' }, finish);
      lease.current = undefined;
      handedOff = true;
      disablePrevention();
      if (destination === 'invalid') {
        router.dismissTo('/recipes');
        notify('無法開啟此配方');
      } else if (copiedId && Platform.OS === 'web') {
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
      if (mounted.current) {
        if (recipeId && attempt.copy) setFailed(true);
        else setFailureNotice((previous) => previous + 1);
      }
    } finally {
      if (!handedOff) {
        pending.current = false;
        if (mounted.current) {
          setSaving(false);
          setSavePresentation(null);
        }
        finish();
        if (lease.current === finish) lease.current = undefined;
      }
    }
  }

  function moveIngredient(from: number, to: number) {
    if (from === to || pending.current || isBackgroundLocked()) return;
    setDraft((current) => {
      const ingredients = [...current.ingredients];
      const [item] = ingredients.splice(from, 1);
      if (!item) return current;
      ingredients.splice(to, 0, item);
      return { ...current, ingredients };
    });
  }

  if (destinationReadFailed) return <RecipeErrorScreen retrying={retryingDestination} onRetry={() => retryRead.current?.()} />;
  if (failed) return <RecipeErrorScreen retrying={false} onRetry={() => setFailed(false)} />;

  const locked = saving || backgroundLocked;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <NavigationBar
        title={recipeId ? '編輯' : '新增配方'}
        leftIcon={recipeId ? 'x' : 'chevron-left'}
        leftIconAccessibilityLabel="返回配方"
        leftIconDisabled={locked}
        onLeftIconPress={() => {
          if (draggingRef.current || pending.current || isBackgroundLocked()) return;
          if (recipeId) {
            if (!guardLeave(() => { disablePrevention(); returnToRecipe(); })) returnToRecipe();
          } else if (router.canGoBack()) router.back();
          else router.replace('/recipes');
        }}
        rightIcon="check"
        rightIconAccessibilityLabel="儲存配方"
        rightIconDisabled={locked || !valid || (!!recipeId && !dirty)}
        rightLoading={!!recipeId && saving && !savePresentation}
        rightAction={confirmAvailable ? (
          <Button label={confirmLabel} level="secondary" showRightIcon={false} onPress={() => confirmWrite.current?.()} />
        ) : undefined}
        onRightIconPress={() => void save()}
      />
      <ScrollView
        ref={formScroll}
        onLayout={measureScrollViewport}
        onContentSizeChange={(_width, height) => { scrollMetrics.current.contentHeight = height; }}
        onScroll={(event) => {
          if (!draggingRef.current) scrollMetrics.current.offset = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        scrollEnabled={!dragging && !locked}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <View pointerEvents={dragging ? "none" : "auto"} importantForAccessibility={dragging ? "no-hide-descendants" : "auto"}>
        <RecipeFields fields={draft} originalName={recipe?.name} addingRecipe={!recipeId}
          disabled={locked} suspended={dragging} onChange={(fields) => {
          if (!draggingRef.current && !pending.current && !isBackgroundLocked()) setDraft((current) => ({ ...current, ...fields }));
        }} />
        </View>
        <View style={styles.add}>
          <View style={styles.addButton}>
            <Button label="新增材料" disabled={locked} onPress={() => ingredientSheet()} />
          </View>
          {!recipeId && <ThemedText themeColor="textSecondary" style={Typography.caption}>＊至少新增一筆原料</ThemedText>}
        </View>
        <RecipeIngredientList
          items={draft.ingredients}
          addingRecipe={!recipeId}
          disabled={locked}
          onDragging={changeDragging}
          scrollAtEdge={scrollAtEdge}
          onEdit={(item) => ingredientSheet(item)}
          onDelete={(id) => {
            if (!draggingRef.current && !pending.current && !isBackgroundLocked()) setDraft((current) => ({
              ...current, ingredients: current.ingredients.filter((item) => item.id !== id),
            }));
          }}
          onMove={moveIngredient}
        />
      </ScrollView>
      {failureNotice > 0 && (
        <View pointerEvents="none" style={styles.failureNotice}>
          <ThemedText accessibilityLiveRegion="polite">儲存失敗請重試</ThemedText>
        </View>
      )}
      {savePresentation && !confirmAvailable && (
        <Modal transparent presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent
          onRequestClose={() => {}}>
          <View style={styles.overlay} accessibilityViewIsModal>
            <View style={styles.panel} accessible accessibilityRole={savePresentation === 'success' ? 'alert' : 'progressbar'}>
              {savePresentation === 'success' ? (
                <View style={styles.successIcon}>
                  <Icon symbol={getIconSymbol('check')!} size={25} color={LightColors.surface} />
                </View>
              ) : <ActivityIndicator size="large" color={LightColors.primary} />}
              <ThemedText>{savePresentation === 'success' ? '儲存成功' : 'Loading...'}</ThemedText>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: LightColors.background },
  content: {
    width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingBottom: LayoutSpacing.xxl, gap: LayoutSpacing.lg,
  },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(28, 28, 30, 0.32)' },
  panel: { width: 128, minHeight: 128, alignItems: 'center', justifyContent: 'center', gap: LayoutSpacing.sm,
    borderRadius: BorderRadius.xl, backgroundColor: LightColors.surface },
  successIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19,
    backgroundColor: '#23A954' },
  failureNotice: { position: 'absolute', bottom: LayoutSpacing.xl, alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.sm,
    borderRadius: BorderRadius.xl, backgroundColor: LightColors.surface },
  add: { alignItems: 'center', gap: LayoutSpacing.md, marginTop: LayoutSpacing.xxl },
  addButton: { flexDirection: 'row' },
});
