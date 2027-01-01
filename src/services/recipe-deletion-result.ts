import { attemptRecipeDeletion, readRecipeDeletionEvidence, type RecipeDeletionAttempt } from '@/services/mock-recipes';
import type { NotifyRecipe } from '@/hooks/recipe-notice-context';
import type { Recipe, RecipeDeletionOperation } from '@/types/recipe';
import { waitForApi } from '@/utils/api-wait';

export function publishRecipeDeletionNotice(
  notify: NotifyRecipe, operation: RecipeDeletionOperation, phase: 'success' | 'failure',
  { canOfferRestore, canRetry }: { canOfferRestore: boolean; canRetry: boolean },
  retried: boolean, resume: (operation: RecipeDeletionOperation, retried: boolean) => void,
) {
  if (phase === 'failure') {
    notify(operation.kind === 'delete' ? '刪除失敗' : '復原失敗', !retried && canRetry ? {
      label: '重試',
      onPress: () => resume(operation, true),
    } : undefined);
  } else if (canOfferRestore) {
    notify('已刪除配方', {
      label: '復原',
      cancelLabel: '確定',
      onPress: () => resume({ ...operation, key: `restore:${operation.key}`, kind: 'restore', revision: operation.revision + 1 }, false),
    });
  }
}

type DeletionResult =
  | { status: 'confirmed-success'; operation: RecipeDeletionOperation; deletionRevision: number; completeSnapshot?: Recipe[] }
  | { status: 'confirmed-failure' | 'unknown' };

export function foregroundRestoreSnapshot(result: DeletionResult, platform: string, locallyCurrent: boolean) {
  if (locallyCurrent && (platform === 'android' || platform === 'ios') &&
      result.status === 'confirmed-success' && result.operation.kind === 'restore') {
    return result.completeSnapshot;
  }
}

export function observeRecipeDeletion(
  userId: string, operation: RecipeDeletionOperation, isActive: () => boolean,
) {
  const identity = { ...operation };
  const deletionRevision = identity.revision + 1;
  let originalResult: RecipeDeletionAttempt | undefined;
  let waiting = false;
  let continued = false;

  const original = isActive() ? attemptRecipeDeletion(userId, identity) : undefined;
  void original?.then((result) => { originalResult = result; }, () => {});

  function originalSuccess(): DeletionResult | undefined {
    if (originalResult?.status === 'saved' || originalResult?.status === 'replayed' ||
        originalResult?.status === 'historical') return successFromHistory();
  }

  function successFromHistory(): DeletionResult {
    return { status: 'confirmed-success', operation: { ...identity }, deletionRevision };
  }

  async function confirmResult(): Promise<DeletionResult> {
    const early = originalSuccess();
    if (early) return early;

    // Only a read started after the original invocation ended can prove absence.
    const refusedBeforeLookup = originalResult?.status === 'not-applied';
    const checked = await waitForApi(readRecipeDeletionEvidence(userId, identity));
    if (checked.kind === 'fulfilled' && checked.value === 'confirmed-success') return successFromHistory();
    // An explicit pre-write refusal is evidence about this invocation. A matching
    // historical receipt takes precedence, and a failed lookup cannot establish its absence.
    const late = originalSuccess();
    if (late) return late;
    if (refusedBeforeLookup && checked.kind === 'fulfilled' &&
        checked.value === 'absent') return { status: 'confirmed-failure' };
    return { status: 'unknown' };
  }

  async function run(action: () => Promise<DeletionResult>): Promise<DeletionResult | undefined> {
    if (!original || !isActive() || waiting || continued) return;
    waiting = true;
    try {
      const result = await action();
      if (!isActive()) return;
      if (result.status !== 'unknown') continued = true;
      return result;
    } finally {
      waiting = false;
    }
  }

  const initial = run(async () => {
    if (!original) return { status: 'unknown' };
    const result = await waitForApi(original);
    if (!isActive()) return { status: 'unknown' };
    if (result.kind !== 'fulfilled') return { status: 'unknown' };
    if (result.value.status === 'saved') {
      return { status: 'confirmed-success', operation: identity, deletionRevision, completeSnapshot: result.value.completeSnapshot };
    }
    return originalSuccess() ?? confirmResult();
  });

  return { initial, confirm: () => run(confirmResult) };
}
