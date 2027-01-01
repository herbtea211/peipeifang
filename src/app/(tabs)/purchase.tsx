import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused, usePreventRemove } from 'expo-router';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PurchaseDetail } from '@/components/purchase-detail';
import { PurchaseQuantityPicker } from '@/components/purchase-quantity-picker';
import { RecipeSkeleton } from '@/components/recipe-skeleton';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { ListGroup } from '@/components/ui/list-group';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { BorderRadius, LayoutSpacing, LightColors, MaxContentWidth, Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useReadRound } from '@/hooks/use-read-round';
import { useRecipeData } from '@/hooks/recipe-data-context';
import { useRecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { RecipeNoticeContext } from '@/hooks/recipe-notice-context';
import { RecipeOperationContext } from '@/hooks/recipe-operation-context';
import { RecipeTabGuardContext } from '@/hooks/recipe-tab-guard';
import { BottomSheetContext } from '@/hooks/use-bottom-sheet';
import {
  confirmPurchaseDeletion, deletePurchaseList, listPurchaseLists, PurchaseDeletionStaleError, PurchaseDeletionUnknownError, PurchaseWriteUnknownError,
  restorePurchaseList, savePurchaseList, updatePurchaseList,
} from '@/services/mock-purchase';
import type { PurchaseList } from '@/types/purchase';
import type { Recipe } from '@/types/recipe';
import { waitForApi } from '@/utils/api-wait';
import { formatQuantity } from '@/utils/recipe-conversion';
import { showAlert, showNativeResultConfirmation } from '@/utils/alert';
import { buildProductPurchase, hasOverlappingPurchaseIngredients } from '@/utils/purchase-draft';

type ListDeletion = { id: string; token: string; kind: 'delete' | 'restore'; retried: boolean };

type Stage = 'index' | 'add' | 'detail' | 'generate-error';

export default function PurchaseScreen() {
  const userId = useAuth().session?.user.id;
  return userId ? <PurchaseJourney key={userId} userId={userId} /> : null;
}

function PurchaseJourney({ userId }: { userId: string }) {
  const focused = useIsFocused();
  const { recipes } = useRecipeData();
  const { acquire, backgroundLocked, isBackgroundLocked, logoutLocked, requestLogout } = useContext(RecipeOperationContext);
  const notify = useContext(RecipeNoticeContext);
  const sheetVisible = useContext(BottomSheetContext)?.visible;
  const registerGuard = useContext(RecipeTabGuardContext);
  const [lists, setLists] = useState<PurchaseList[]>([]);
  const [stage, setStage] = useState<Stage>('index');
  const [draft, setDraft] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [picker, setPicker] = useState<Recipe>();
  const [detailId, setDetailId] = useState<string>();
  const [name, setName] = useState<string>();
  const [working, setWorking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirmUnknown, setConfirmUnknown] = useState<(() => Promise<boolean>)>();
  const [deleting, setDeleting] = useState(false);
  const [deletionUnknown, setDeletionUnknown] = useState<(() => Promise<boolean>)>();
  const [deletionQueue, setDeletionQueue] = useState<ListDeletion[]>([]);
  const queuedDeletion = deletionQueue[0];
  const [deletionCompletion, setDeletionCompletion] = useState<(() => void)>();
  const [checking, setChecking] = useState(false);
  const confirming = useRef(false);
  const active = useRef(false);
  const operation = useRef<(() => void) | undefined>(undefined);
  const deletionPrompt = useRef<(() => void) | undefined>(undefined);
  const pickerLease = useRef<(() => void) | undefined>(undefined);
  const prompting = useRef(false);
  const attemptedList = useRef<PurchaseList | undefined>(undefined);
  const availableRecipes = recipes?.filter(({ deletedAt }) => deletedAt === null) ?? [];
  const selected = availableRecipes.flatMap((recipe) => {
    const amount = draft.get(recipe.id);
    return amount === undefined ? [] : [{ recipe, amount }];
  });
  const overlaps = hasOverlappingPurchaseIngredients(selected);
  const canGenerate = selected.length > 0 && selected.length === draft.size && !overlaps;
  const detail = lists.find(({ id }) => id === detailId);
  const locked = working || backgroundLocked || logoutLocked;

  const load = useCallback(() => listPurchaseLists(userId), [userId]);
  const { status, start } = useReadRound({ load, accept: setLists, initiallyLoading: true });
  useRecipeDetailDestination(() => status === 'ready' || status === 'failed');
  useLayoutEffect(() => {
    active.current = true;
    void start();
    return () => {
      active.current = false;
      deletionPrompt.current?.();
      deletionPrompt.current = undefined;
      pickerLease.current?.();
      operation.current?.();
    };
  }, [start]);

  const closePicker = useCallback(() => {
    setPicker(undefined);
    const finish = pickerLease.current;
    pickerLease.current = undefined;
    finish?.();
  }, []);

  const backToIndex = useCallback(() => {
    setStage('index');
    setDraft(new Map());
    setName(undefined);
    attemptedList.current = undefined;
  }, []);

  const leave = useCallback((proceed: () => void) => {
    if (deletionPrompt.current || operation.current || isBackgroundLocked() || prompting.current) return true;
    if (pickerLease.current) {
      closePicker();
      return true;
    }
    if (stage === 'add' && draft.size > 0) {
      prompting.current = true;
      showAlert('現在返回將捨棄正在建立的清單，您確定要返回嗎？',
        undefined, [
          { text: '繼續建立', style: 'cancel', onPress: () => { prompting.current = false; } },
          { text: '捨棄', onPress: () => {
            prompting.current = false;
            if (!active.current || operation.current || isBackgroundLocked()) return;
            proceed();
          } },
        ]);
      return true;
    }
    return false;
  }, [closePicker, draft, isBackgroundLocked, stage]);

  const disablePrevention = usePreventRemove(focused && (locked || !!picker ||
    (stage === 'add' && draft.size > 0) || (stage === 'detail' && name !== undefined && name !== detail?.name)), ({ repeat }) => {
    if (!leave(repeat)) repeat();
  });

  useFocusEffect(useCallback(() => {
    function switchTab(next: () => void) {
      const exit = () => { backToIndex(); disablePrevention(); next(); };
      if (leave(exit)) return true;
      if (stage !== 'index') backToIndex();
      return false;
    }

    registerGuard(switchTab);
    const back = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', () => {
      if (deletionPrompt.current || operation.current || isBackgroundLocked()) return true;
      if (stage === 'index') return false;
      const exit = stage === 'detail' && name !== undefined ? () => setName(undefined) : backToIndex;
      if (!leave(exit)) exit();
      return true;
    }) : undefined;

    return () => {
      back?.remove();
      registerGuard(switchTab, 'release');
    };
  }, [backToIndex, disablePrevention, isBackgroundLocked, leave, name, registerGuard, stage]));

  function deselect(recipeId: string) {
    if (locked || pickerLease.current || operation.current || isBackgroundLocked()) return;
    setDraft((current) => {
      if (!current.has(recipeId)) return current;
      const next = new Map(current);
      next.delete(recipeId);
      return next;
    });
    attemptedList.current = undefined;
  }

  function pick(recipe: Recipe) {
    if (locked || pickerLease.current || operation.current || isBackgroundLocked()) return;
    const finish = acquire();
    if (!finish) return;
    pickerLease.current = finish;
    setPicker(recipe);
  }

  function holdUnknown(error: PurchaseWriteUnknownError, accept: (list: PurchaseList) => void) {
    setConfirmUnknown(() => async () => {
      const saved = await error.confirm();
      if (!saved || !active.current) return false;
      accept(saved);
      const finish = operation.current;
      operation.current = undefined;
      finish?.();
      setConfirmUnknown(undefined);
      setGenerating(false);
      setWorking(false);
      return true;
    });
  }

  async function checkUnknown() {
    if (!confirmUnknown || confirming.current) return;
    confirming.current = true;
    setChecking(true);
    try {
      await confirmUnknown();
    } finally {
      confirming.current = false;
      if (active.current) setChecking(false);
    }
  }

  async function generate() {
    if (operation.current || isBackgroundLocked()) return;
    const now = new Date();
    const id = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const list = attemptedList.current ?? (canGenerate ? buildProductPurchase(selected, id, now) : null);
    if (!list) return;
    const finish = acquire();
    if (!finish) return;
    operation.current = finish;
    setWorking(true);
    setGenerating(true);
    attemptedList.current = list;
    function accept(saved: PurchaseList) {
      setLists((current) => [saved, ...current.filter(({ id }) => id !== saved.id)]);
      setDetailId(saved.id);
      setDraft(new Map());
      setStage('detail');
      attemptedList.current = undefined;
    }
    let unresolved = false;
    try {
      const saved = await savePurchaseList(userId, list);
      if (active.current) accept(saved);
    } catch (error) {
      if (error instanceof PurchaseWriteUnknownError) {
        unresolved = true;
        if (active.current) holdUnknown(error, accept);
      } else if (active.current) setStage('generate-error');
    } finally {
      if (!unresolved) {
        operation.current = undefined;
        finish();
        if (active.current) {
          setGenerating(false);
          setWorking(false);
        }
      }
    }
  }

  async function changeDetail(change: { name: string } | { itemId: string; checked: boolean }) {
    if (!detail || operation.current || isBackgroundLocked()) return;
    const finish = acquire();
    if (!finish) return;
    operation.current = finish;
    setWorking(true);
    function accept(updated: PurchaseList) {
      setLists((current) => current.map((list) => list.id === updated.id ? updated : list));
      if ('name' in change) {
        Keyboard.dismiss();
        setName(undefined);
      }
    }
    let unresolved = false;
    try {
      const updated = await updatePurchaseList(userId, detail.id, change);
      if (!active.current) return;
      if (!updated) throw new Error('Missing purchase list');
      accept(updated);
    } catch (error) {
      if (error instanceof PurchaseWriteUnknownError) {
        unresolved = true;
        if (active.current) holdUnknown(error, accept);
      } else if (active.current) showAlert('儲存失敗', '請重試一次');
    } finally {
      if (!unresolved) {
        operation.current = undefined;
        finish();
        if (active.current) setWorking(false);
      }
    }
  }

  const offerDeletion = useCallback((intent: ListDeletion) => {
    if (active.current) setDeletionQueue((current) =>
      current.some(({ token, kind }) => token === intent.token && kind === intent.kind) ? current : [...current, intent]);
  }, []);

  const runListDeletion = useCallback(async (intent: ListDeletion, release: () => void) => {
    operation.current = release;
    setWorking(true);
    setDeleting(true);

    let completed = false;
    const isCurrent = () => !completed && active.current && operation.current === release;
    function complete(result?: PurchaseList[], stale = false) {
      if (!isCurrent()) return;
      completed = true;
      const current = result?.find(({ id }) => id === intent.id);
      if (result) setLists(result);
      setDeletionUnknown(undefined);
      setDeleting(false);
      setDeletionCompletion(() => () => {
        operation.current = undefined;
        release();
        setWorking(false);
        if (stale) return;
        if (!result) {
          notify(intent.kind === 'delete' ? '刪除失敗' : '復原失敗', intent.retried ? undefined : {
            label: '重試', onPress: () => offerDeletion({ ...intent, retried: true }),
          });
        } else if (intent.kind === 'delete' && !current) {
          notify('已刪除採購清單', {
            label: '復原', cancelLabel: '確定',
            onPress: () => offerDeletion({ ...intent, kind: 'restore', retried: false }),
          });
        }
      });
    }

    function unknown(read: () => Promise<PurchaseList[] | undefined>) {
      if (!isCurrent()) return;
      setDeleting(false);
      setDeletionUnknown(() => async () => {
        if (!isCurrent()) return false;
        const result = await waitForApi(read());
        if (result.kind !== 'fulfilled' || !result.value || !isCurrent()) return false;
        complete(result.value);
        return true;
      });
    }

    function reject(error: unknown) {
      if (error instanceof PurchaseDeletionStaleError) complete(undefined, true);
      else if (error instanceof PurchaseDeletionUnknownError) unknown(error.confirm);
      else complete();
    }

    const write = intent.kind === 'delete' ? deletePurchaseList : restorePurchaseList;
    const original = write(userId, intent.id, intent.token);
    const result = await waitForApi(original);
    if (result.kind === 'fulfilled') complete(result.value);
    else if (result.kind === 'rejected') reject(result.error);
    else {
      unknown(() => confirmPurchaseDeletion(userId, intent.id, intent.token, intent.kind === 'restore'));
      void original.then(() => {
        if (!isCurrent()) return;
        // A delayed ACK can describe an older snapshot. Reconfirm against storage before publishing.
        void waitForApi(confirmPurchaseDeletion(userId, intent.id, intent.token, intent.kind === 'restore'))
          .then((latest) => { if (latest.kind === 'fulfilled' && latest.value) complete(latest.value); });
      }, reject);
    }
  }, [notify, offerDeletion, userId]);

  useLayoutEffect(() => {
    if (!deletionCompletion) return;
    const frame = requestAnimationFrame(() => {
      setDeletionCompletion(undefined);
      deletionCompletion();
    });
    return () => cancelAnimationFrame(frame);
  }, [deletionCompletion]);

  useLayoutEffect(() => {
    if (!queuedDeletion || !focused || stage !== 'index' || status !== 'ready' || locked || sheetVisible ||
        operation.current || deletionPrompt.current || isBackgroundLocked()) return;
    const frame = requestAnimationFrame(() => {
      if (!active.current || operation.current || deletionPrompt.current || isBackgroundLocked()) return;
      const exists = lists.some(({ id }) => id === queuedDeletion.id);
      if (exists !== (queuedDeletion.kind === 'delete')) {
        setDeletionQueue((current) => current.slice(1));
        return;
      }
      const release = acquire();
      if (!release) return;
      setDeletionQueue((current) => current.slice(1));
      void runListDeletion(queuedDeletion, release);
    });
    return () => cancelAnimationFrame(frame);
  }, [acquire, focused, isBackgroundLocked, lists, locked, queuedDeletion, runListDeletion, sheetVisible, stage, status]);

  function confirmDelete(id: string) {
    if (!focused || stage !== 'index' || locked || sheetVisible || deletionPrompt.current || operation.current ||
        isBackgroundLocked() || !lists.some((list) => list.id === id)) return;
    const release = acquire();
    if (!release) return;
    deletionPrompt.current = release;
    setWorking(true);
    function finishPrompt() {
      if (deletionPrompt.current !== release || !active.current) return false;
      deletionPrompt.current = undefined;
      return true;
    }
    const cancel = () => {
      if (!finishPrompt()) return;
      release();
      setWorking(false);
    };
    try {
      showAlert('確定刪除這個採購清單？', undefined, [
        { text: '取消', style: 'cancel', onPress: cancel },
        { text: '刪除', style: 'destructive', onPress: () => {
          if (!finishPrompt()) return;
          const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
          void runListDeletion({ id, token, kind: 'delete', retried: false }, release);
        } },
      ], Platform.OS === 'android' ? { cancelable: true, onDismiss: cancel } : undefined);
    } catch {
      cancel();
    }
  }

  const checkDeletion = useCallback(async () => {
    if (!deletionUnknown || confirming.current || !operation.current) return;
    confirming.current = true;
    setChecking(true);
    try {
      await deletionUnknown();
    } catch {
      // A failed read still leaves the original write outcome unknown.
    } finally {
      confirming.current = false;
      if (active.current) setChecking(false);
    }
  }, [deletionUnknown]);

  const promptDeletionCheck = useCallback(() => {
    if (!deletionUnknown || confirming.current || !operation.current) return;
    if (Platform.OS === 'web') {
      try {
        if (!window.confirm('尚未確認操作結果\n\n重新確認結果')) return;
      } catch {
        return;
      }
    }
    void checkDeletion();
  }, [checkDeletion, deletionUnknown]);

  useEffect(() => {
    if (!deletionUnknown) return;
    if (Platform.OS === 'web') {
      promptDeletionCheck();
      return;
    }
    return showNativeResultConfirmation(() => active.current && !!operation.current && !confirming.current,
      () => void checkDeletion());
  }, [checkDeletion, deletionUnknown, promptDeletionCheck]);

  function back(exit: () => void) {
    if (!leave(exit)) exit();
  }

  const native = Platform.OS === 'android' || Platform.OS === 'ios';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      {stage === 'index' && (
        <>
          <NavigationBar title="採購清單" leftText={native ? '登出' : undefined}
            leftTextDisabled={locked || !!sheetVisible || !focused} onLeftTextPress={() => requestLogout()}
            rightIcon="plus" rightIconAccessibilityLabel="新增採購清單"
            rightIconDisabled={locked || status !== 'ready' || availableRecipes.length === 0}
            onRightIconPress={() => { if (availableRecipes.length > 0 && status === 'ready' && !isBackgroundLocked() && !operation.current) setStage('add'); }} />
          {deletionUnknown && !checking ? (
            <View style={styles.deletionConfirmation}>
              <Button label="重新確認結果" level="secondary" showRightIcon={false} onPress={promptDeletionCheck} />
            </View>
          ) : (deleting || checking) ? (
            <ActivityIndicator accessibilityLabel="確認操作結果中" color={LightColors.primary} />
          ) : null}
          <ScrollView contentContainerStyle={styles.content} scrollEnabled={!locked}>
            {status === 'loading' && <RecipeSkeleton page="index" label="載入採購清單中" />}
            {status === 'failed' && (
              <Pressable accessibilityRole="button" disabled={locked} onPress={() => void start()}>
                <ThemedText themeColor="primary">重試</ThemedText>
              </Pressable>
            )}
            {status === 'ready' && (lists.length ? (
              <ListGroup items={lists.map((list) => ({
                id: list.id, label: list.name, rightIcon: 'chevron-right',
                onDelete: locked ? undefined : () => confirmDelete(list.id),
                labelDetail: list.items.map(({ name: itemName }) => itemName).join('、'),
                onPress: locked ? undefined : () => {
                  if (isBackgroundLocked() || operation.current) return;
                  setDetailId(list.id);
                  setStage('detail');
                },
              }))} />
            ) : <Image source={require('../../../assets/images/recipes/empty.png')} style={styles.empty} contentFit="contain" />)}
          </ScrollView>
        </>
      )}
      {stage === 'add' && (
        <>
          <NavigationBar title="選擇成品" leftIcon="chevron-left" leftIconAccessibilityLabel="返回採購清單"
            leftIconDisabled={locked} onLeftIconPress={() => back(backToIndex)}
            rightIcon="check" rightIconAccessibilityLabel="生成採購清單"
            rightIconDisabled={locked || !canGenerate}
            onRightIconPress={() => void generate()} />
          <ScrollView contentContainerStyle={styles.content}>
            <ListGroup items={availableRecipes.map((recipe) => {
              const amount = draft.get(recipe.id);
              return {
                id: recipe.id, label: recipe.name,
                detail: amount === undefined ? undefined : formatQuantity(amount),
                rightIcon: amount === undefined ? undefined : 'check',
                rightIconActionLabel: `取消選擇 ${recipe.name}`,
                onRightIconPress: locked || amount === undefined ? undefined : () => deselect(recipe.id),
                onPress: locked ? undefined : () => pick(recipe),
              };
            })} />
            {overlaps && (
              <ThemedText>目前無法生成含同名原料的採購清單。</ThemedText>
            )}
          </ScrollView>
        </>
      )}
      {stage === 'detail' && detail && (
        <PurchaseDetail list={detail} name={name} locked={locked}
          onBack={() => back(name === undefined ? backToIndex : () => setName(undefined))}
          onEdit={() => setName(detail.name)} onChangeName={setName}
          onSaveName={() => { if (name?.trim()) void changeDetail({ name }); }}
          onToggle={(itemId, checked) => void changeDetail({ itemId, checked })} />
      )}
      {stage === 'generate-error' && !generating && (
        <Modal presentationStyle="fullScreen" onRequestClose={() => back(backToIndex)}>
          <SafeAreaView style={styles.screen} accessibilityViewIsModal>
            <View style={styles.failureSpacer} />
            <View style={[styles.content, styles.failure]}>
              <Image source={require('../../../assets/images/purchase/generate-error.png')} style={styles.failureArt} contentFit="contain" />
              <ThemedText style={Typography.body}>
                抱歉～生成失敗，可
                <ThemedText onPress={() => { if (!operation.current && !isBackgroundLocked()) backToIndex(); }}
                  accessibilityRole="button" themeColor="primary">返回清單</ThemedText>
                或
                <ThemedText onPress={() => void generate()} accessibilityRole="button" themeColor="primary">重試</ThemedText>一次
              </ThemedText>
            </View>
          </SafeAreaView>
        </Modal>
      )}
      {picker && <PurchaseQuantityPicker recipe={picker}
        initial={draft.get(picker.id) ?? picker.latestQuantity}
        onCancel={closePicker} onConfirm={(amount) => {
          if (!pickerLease.current) return;
          setDraft((current) => new Map(current).set(picker.id, amount));
          attemptedList.current = undefined;
          closePicker();
        }} />}
      {(generating || confirmUnknown) && <Modal presentationStyle="fullScreen" onRequestClose={() => {}}>
        <View style={[styles.loading, !confirmUnknown && styles.generating]} accessibilityViewIsModal>
          <View style={[styles.loadingCard, !confirmUnknown && styles.generatingCard]}>
            {confirmUnknown ? (
              <>
                <ThemedText accessibilityLiveRegion="polite" style={Typography.button}>目前無法確認儲存結果</ThemedText>
                <Pressable accessibilityRole="button" disabled={checking} onPress={() => void checkUnknown()}>
                  <ThemedText themeColor={checking ? 'mutedText' : 'primary'}>
                    {checking ? '確認中' : '確認結果'}
                  </ThemedText>
                </Pressable>
              </>
            ) : (
              <>
                <ActivityIndicator size="large" accessibilityLabel="正在為您計算所需的材料" color={LightColors.primary} />
                <ThemedText style={Typography.button}>正在為您計算所需的材料</ThemedText>
              </>
            )}
          </View>
        </View>
      </Modal>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: LightColors.background },
  content: {
    width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.md, gap: LayoutSpacing.lg,
  },
  deletionConfirmation: { alignItems: 'center', paddingVertical: LayoutSpacing.sm },
  empty: { width: '84%', maxWidth: 300, aspectRatio: 1, alignSelf: 'center', marginTop: LayoutSpacing.xxl },
  failureSpacer: { height: '16%' },
  failure: { maxWidth: 296, gap: LayoutSpacing.sm },
  failureArt: { width: '100%', aspectRatio: 546 / 570 },
  loading: { flex: 1, padding: LayoutSpacing.xxl, justifyContent: 'center', backgroundColor: LightColors.background },
  generating: { justifyContent: 'flex-start', paddingTop: '39%' },
  generatingCard: { alignItems: 'flex-start', paddingHorizontal: LayoutSpacing.lg },
  loadingCard: {
    width: '100%', maxWidth: 320, minHeight: 240, alignSelf: 'center', alignItems: 'center',
    justifyContent: 'center', gap: LayoutSpacing.lg, backgroundColor: LightColors.surface, borderRadius: BorderRadius.xl,
  },
});
