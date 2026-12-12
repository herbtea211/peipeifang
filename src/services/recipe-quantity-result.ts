import { attemptRecipeQuantity, readRecipeQuantityEvidence } from '@/services/mock-recipes';
import type { RecipeQuantityOperation } from '@/types/recipe';
import { waitForApi } from '@/utils/api-wait';

type QuantityResult = 'confirmed-success' | 'confirmed-failure' | 'unknown';

export function observeRecipeQuantity(userId: string, operation: RecipeQuantityOperation) {
  const identity = { ...operation };
  let terminal: 'success' | 'refused' | undefined;
  let persistenceStarted = false;
  let originalSettled = false;
  let sawReceipt = false;
  let conflict = false;
  let waiting = false;
  let continued = false;

  // The observer starts exactly one write. Every subsequent confirmation is a read.
  const original = attemptRecipeQuantity(userId, identity, () => {
    persistenceStarted = true;
  }).then(({ status }) => {
    terminal = status === 'not-started' ? 'refused' : 'success';
  }).finally(() => {
    originalSettled = true;
  });

  function knownResult(): QuantityResult | undefined {
    if (sawReceipt && terminal === 'refused') conflict = true;
    if (conflict) return 'unknown';
    // A still-pending pre-write check may report a refusal even after we see a receipt.
    if (terminal === 'success' || (sawReceipt && (persistenceStarted || originalSettled))) {
      return 'confirmed-success';
    }
  }

  async function confirm(): Promise<QuantityResult> {
    const early = knownResult();
    if (early) return early;

    const refusedBeforeLookup = terminal === 'refused';
    const checked = await waitForApi(readRecipeQuantityEvidence(userId, identity));
    if (checked.kind === 'fulfilled' && checked.value === 'confirmed-success') sawReceipt = true;
    const late = knownResult();
    if (late) return late;
    if (refusedBeforeLookup && checked.kind === 'fulfilled' && checked.value === 'absent') {
      return 'confirmed-failure';
    }
    return 'unknown';
  }

  async function run(action: () => Promise<QuantityResult>): Promise<QuantityResult | undefined> {
    if (waiting || continued) return;
    waiting = true;
    try {
      const result = await action();
      if (result !== 'unknown') continued = true;
      return result;
    } finally {
      waiting = false;
    }
  }

  const initial = run(async () => {
    const waited = await waitForApi(original);
    if (waited.kind !== 'fulfilled') return 'unknown';
    const result = knownResult();
    if (result) return result;
    return terminal === 'refused' ? confirm() : 'unknown';
  });

  return { initial, confirm: () => run(confirm) };
}

export type RecipeQuantityDepartureResult = 'saved' | 'unknown' | 'retry-or-discard' | 'discarded';

export function resolveRecipeQuantityDeparture(
  userId: string, operation: RecipeQuantityOperation, isCurrent: () => boolean,
) {
  const identity = { ...operation };
  let state: 'waiting' | 'unknown' | 'retry-or-discard' | 'done' = 'waiting';
  let autoRetry = true;
  let observer: ReturnType<typeof observeRecipeQuantity> | undefined;

  function startAttempt() {
    observer = observeRecipeQuantity(userId, identity);
    return observer.initial;
  }

  async function collect(result: Promise<QuantityResult | undefined>): Promise<RecipeQuantityDepartureResult | undefined> {
    let value = await result;
    if (!isCurrent()) return;
    if (value === 'confirmed-failure' && autoRetry) {
      autoRetry = false;
      value = await startAttempt();
      if (!isCurrent()) return;
    }

    if (value === 'confirmed-success') {
      state = 'done';
      return 'saved';
    }
    if (value === 'confirmed-failure') {
      state = 'retry-or-discard';
      return state;
    }
    state = 'unknown';
    return state;
  }

  const initial = isCurrent() ? collect(startAttempt()) : Promise.resolve(undefined);
  return {
    initial,
    confirm: () => {
      if (!isCurrent() || state !== 'unknown' || !observer) return;
      state = 'waiting';
      return collect(observer.confirm());
    },
    retry: () => {
      if (!isCurrent() || state !== 'retry-or-discard') return;
      state = 'waiting';
      autoRetry = true;
      return collect(startAttempt());
    },
    discard: (): RecipeQuantityDepartureResult | undefined => {
      if (!isCurrent() || state !== 'retry-or-discard') return;
      state = 'done';
      return 'discarded';
    },
  };
}
