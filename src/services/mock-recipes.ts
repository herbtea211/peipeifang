import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Recipe, RecipeDeletionOperation, RecipeDraft, RecipeIndexEntry, RecipeQuantityOperation, RecipeReadResult, RecipeResultEvidence, RecipeResultOperation, RecipeSnapshot } from '@/types/recipe';

import { isRecipeUnit, parseRecipeQuantity, validRecipeDraft } from '@/utils/recipe-validation';

function storageKey(userId: string) {
  return `peipeifang.recipes.v1.${encodeURIComponent(userId)}`;
}

function isIndexEntry(value: unknown): value is RecipeIndexEntry {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Partial<RecipeIndexEntry>;
  return typeof entry.id === 'string' && typeof entry.userId === 'string' &&
    typeof entry.name === 'string' && typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt)) &&
    (entry.deletionRevision === undefined || (Number.isSafeInteger(entry.deletionRevision) && entry.deletionRevision >= 0)) &&
    (entry.deletedAt === null || typeof entry.deletedAt === 'string');
}

async function readSnapshot(userId: string): Promise<RecipeSnapshot> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  if (raw === null) return { recipes: [] };

  const snapshot = JSON.parse(raw) as Partial<RecipeSnapshot> | null;
  if (!Array.isArray(snapshot?.recipes) || !snapshot.recipes.every(isIndexEntry)) {
    throw new Error('Invalid recipe snapshot');
  }
  return { ...snapshot, recipes: snapshot.recipes };
}

// The caller supplies the original operation's owner. A receipt is historical, not a recipe snapshot.
export async function readRecipeResult(userId: string, operation: RecipeResultOperation): Promise<RecipeResultEvidence> {
  const snapshot = await readSnapshot(userId);
  const { kind, key } = operation;
  const ownsRecipe = (recipeId: string) =>
    snapshot.recipes.some((recipe) => recipe.id === recipeId && recipe.userId === userId);

  switch (operation.kind) {
    case 'create':
    case 'save-as': {
      const records = snapshot.completedCreates;
      const receipt = records && Object.hasOwn(records, key) ? records[key] : undefined;
      const sourceId = operation.kind === 'save-as' ? operation.sourceId : null;
      if (receipt?.recipeId === key && receipt.fingerprint === operation.fingerprint &&
          receipt.sourceId === sourceId && ownsRecipe(receipt.recipeId)) {
        return { status: 'confirmed-success', kind: operation.kind, recipeId: receipt.recipeId };
      }
      break;
    }
    case 'update': {
      const records = snapshot.completedUpdates;
      const receipt = records && Object.hasOwn(records, key) ? records[key] : undefined;
      if (receipt?.recipeId === operation.id && receipt.fingerprint === operation.fingerprint && ownsRecipe(operation.id)) {
        return { status: 'confirmed-success', kind: 'update', recipeId: operation.id };
      }
      break;
    }
    case 'quantity':
      if (isQuantityOperation(userId, operation) && hasQuantityReceipt(snapshot, userId, operation)) {
        return { status: 'confirmed-success', kind: 'quantity', recipeId: operation.id };
      }
      break;
    case 'delete':
    case 'restore': {
      const records = snapshot.completedDeletions;
      const receipt = records && Object.hasOwn(records, key) ? records[key] : undefined;
      if (receipt?.id === operation.id && receipt.kind === kind && receipt.revision === operation.revision &&
          ownsRecipe(operation.id)) {
        return { status: 'confirmed-success', kind, recipeId: operation.id, deletionRevision: receipt.revision + 1 };
      }
      break;
    }
  }
  return { status: 'unknown' };
}

function isDeletionLedger(ledger: RecipeSnapshot['completedDeletions']) {
  return ledger === undefined || (!!ledger && typeof ledger === 'object' && !Array.isArray(ledger) &&
    Object.entries(ledger).every(([key, receipt]) => !!key && !!receipt && typeof receipt.id === 'string' &&
      !!receipt.id && Number.isSafeInteger(receipt.revision) && receipt.revision >= 0 &&
      (receipt.kind === 'delete' || receipt.kind === 'restore')));
}

function hasCompleteDeletionHistory(recipe: RecipeIndexEntry, ledger: RecipeSnapshot['completedDeletions']) {
  const revision = recipe.deletionRevision ?? 0;
  const receipts = Object.values(ledger ?? {}).filter((receipt) => receipt.id === recipe.id);
  const revisions = new Set(receipts.map((receipt) => receipt.revision));
  return receipts.length === revision && revisions.size === revision &&
    (recipe.deletedAt !== null) === (revision % 2 === 1) &&
    receipts.every((receipt) => receipt.revision < revision &&
      receipt.kind === (receipt.revision % 2 === 0 ? 'delete' : 'restore'));
}

export async function readRecipeDeletionEvidence(userId: string, operation: RecipeDeletionOperation) {
  if (!userId || !operation.id || !operation.key || !Number.isSafeInteger(operation.revision) || operation.revision < 0 ||
      (operation.kind !== 'delete' && operation.kind !== 'restore')) return 'unknown' as const;
  const snapshot = await readSnapshot(userId);
  const owners = snapshot.recipes.filter(({ id, userId: owner }) => id === operation.id && owner === userId);
  const [recipe] = owners;
  const ledger = snapshot.completedDeletions;
  if (!isDeletionLedger(ledger)) return 'unknown' as const;
  if (owners.length !== 1 || !recipe || !isCompleteRecipe(recipe) ||
      (recipe.deletedAt !== null && !Number.isFinite(Date.parse(recipe.deletedAt)))) return 'unknown' as const;

  if (ledger && Object.hasOwn(ledger, operation.key)) {
    const receipt = ledger[operation.key];
    return receipt?.id === operation.id && receipt?.kind === operation.kind && receipt?.revision === operation.revision &&
      ((recipe.deletionRevision ?? 0) > operation.revision + 1 ||
        (recipe.deletionRevision === operation.revision + 1 && (recipe.deletedAt !== null) === (operation.kind === 'delete')))
      ? 'confirmed-success' as const : 'unknown' as const;
  }

  return hasCompleteDeletionHistory(recipe, ledger) ? 'absent' as const : 'unknown' as const;
}

export async function readRecipeIndexAfterDeletion(userId: string, operation: RecipeDeletionOperation) {
  const snapshot = await readSnapshot(userId);
  const targets = snapshot.recipes.filter(({ id, userId: owner }) => id === operation.id && owner === userId);
  const [target] = targets;
  return {
    recipes: completeActiveRecipes(snapshot, userId),
    canOfferRestore: operation.kind === 'delete' && targets.length === 1 && !!target && target.deletedAt !== null &&
      Number.isFinite(Date.parse(target.deletedAt)) && target.deletionRevision === operation.revision + 1,
    canRetry: targets.length === 1 && !!target && isCompleteRecipe(target) &&
      (target.deletedAt === null || Number.isFinite(Date.parse(target.deletedAt))) &&
      isDeletionLedger(snapshot.completedDeletions) && hasCompleteDeletionHistory(target, snapshot.completedDeletions) &&
      !Object.hasOwn(snapshot.completedDeletions ?? {}, operation.key) &&
      (target.deletionRevision ?? 0) === operation.revision &&
      (target.deletedAt === null) === (operation.kind === 'delete'),
  };
}

function activeRecipes(snapshot: RecipeSnapshot, userId: string): RecipeIndexEntry[] {
  return snapshot.recipes
    .filter((entry) => entry.userId === userId && entry.deletedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function completeActiveRecipes(snapshot: RecipeSnapshot, userId: string): Recipe[] {
  const ids = new Set<string>();
  for (const recipe of snapshot.recipes) {
    if (recipe.userId !== userId) continue;
    if (ids.has(recipe.id)) throw new Error('Duplicate recipe ID');
    ids.add(recipe.id);
  }
  return activeRecipes(snapshot, userId).map((recipe) => {
    if (!isCompleteRecipe(recipe)) throw new Error('Invalid full recipe list');
    return { ...recipe, ingredients: [...recipe.ingredients].sort((a, b) => a.sortOrder - b.sortOrder) };
  });
}

export async function listCompleteRecipes(userId: string): Promise<Recipe[]> {
  return completeActiveRecipes(await readSnapshot(userId), userId);
}

export async function listRecipes(userId: string): Promise<RecipeIndexEntry[]> {
  // TODO: Read the authenticated user's recipe index from the production API.
  return activeRecipes(await readSnapshot(userId), userId);
}

const writes = new Map<string, Promise<void>>();

function serializeWrite<T>(userId: string, write: () => Promise<T>): Promise<T> {
  const result = (writes.get(userId) ?? Promise.resolve()).then(write);
  const settled = result.then(() => undefined, () => undefined);
  writes.set(userId, settled);
  void settled.then(() => {
    if (writes.get(userId) === settled) writes.delete(userId);
  });
  return result;
}

function isStoredQuantity(value: unknown): value is number {
  return typeof value === 'number' && parseRecipeQuantity(String(value)) !== null;
}

function isCompleteRecipe(entry: RecipeIndexEntry): entry is Recipe {
  const recipe = entry as Partial<Recipe>;
  if (!entry.id || !entry.userId || !entry.name.trim() ||
    !isStoredQuantity(recipe.originalQuantity) || !isStoredQuantity(recipe.latestQuantity) ||
    !isRecipeUnit(recipe.unit) ||
    (recipe.quantityRevision !== undefined && (!Number.isSafeInteger(recipe.quantityRevision) || recipe.quantityRevision < 0)) || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length) {
    return false;
  }

  const ids = new Set<string>();
  const slots = new Set<number>();
  for (const item of recipe.ingredients) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) || item.recipeId !== entry.id ||
      typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 20 ||
      !isStoredQuantity(item.quantity) || !isRecipeUnit(item.unit) ||
      !Number.isSafeInteger(item.sortOrder) || item.sortOrder < 0 || slots.has(item.sortOrder)) return false;
    ids.add(item.id);
    slots.add(item.sortOrder);
  }
  return true;
}

function readComplete(snapshot: RecipeSnapshot, userId: string, id: string): RecipeReadResult {
  const matches = snapshot.recipes.filter((entry) => entry.id === id && entry.userId === userId);
  if (matches.length > 1) throw new Error('Duplicate recipe ID');
  const [entry] = matches;
  if (!entry) return { status: snapshot.recipes.some((item) => item.id === id) ? 'forbidden' : 'missing' };
  if (entry.deletedAt !== null) {
    if (!Number.isFinite(Date.parse(entry.deletedAt))) throw new Error('Invalid recipe deletion date');
    return { status: 'deleted' };
  }
  if (!isCompleteRecipe(entry)) throw new Error('Incomplete recipe');
  return { status: 'found', recipe: entry };
}

type QuantityUpdate = {
  quantity: number;
  unit: string;
  revision: number;
  state: 'pending' | 'saved' | 'failed' | 'skipped';
};

const quantityUpdates = new Map<string, QuantityUpdate>();
const quantityReads = new Map<string, Set<{ update?: QuantityUpdate; reset: boolean }>>();

function quantityKey(userId: string, recipeId: string) {
  return JSON.stringify([userId, recipeId]);
}

export async function getRecipe(userId: string, id: string): Promise<RecipeReadResult> {
  const key = quantityKey(userId, id);
  const reader = { update: quantityUpdates.get(key), reset: false };
  const readers = quantityReads.get(key) ?? new Set();
  readers.add(reader);
  quantityReads.set(key, readers);
  try {
    // TODO: Read and validate the authenticated owner's full recipe from the production API.
    let snapshot = await readSnapshot(userId);
    // A failed follow-up can leave an earlier, now committed quantity in storage.
    if (reader.update?.state === 'failed' || reader.update?.state === 'skipped') {
      snapshot = await readSnapshot(userId);
    }
    while (reader.reset) {
      reader.reset = false;
      snapshot = await readSnapshot(userId);
    }
    const result = readComplete(snapshot, userId, id);
    if (result.status !== 'found') return result;

    const update = reader.update;
    const recipe = result.recipe;
    const matching = update?.unit === recipe.unit && update.revision === (recipe.quantityRevision ?? 0)
      ? update : undefined;
    return {
      status: 'found',
      pendingQuantity: matching?.state === 'pending' ? matching.quantity : undefined,
      recipe: {
        ...recipe,
        latestQuantity: matching?.state === 'saved' ? matching.quantity : recipe.latestQuantity,
        ingredients: [...recipe.ingredients].sort((a, b) => a.sortOrder - b.sortOrder),
      },
    };
  } finally {
    readers.delete(reader);
    if (!readers.size) quantityReads.delete(key);
  }
}

function refreshQuantityReaders(userId: string, recipe: Recipe) {
  const key = quantityKey(userId, recipe.id);
  const update = quantityUpdates.get(key);
  if (update && update.revision !== recipe.quantityRevision) {
    update.state = 'skipped';
    quantityUpdates.delete(key);
  }
  quantityReads.get(key)?.forEach((reader) => { reader.reset = true; });
}

export function updateLatestQuantity(
  userId: string, recipeId: string, unit: string, quantity: number, onFailure: () => void, revision = 0,
) {
  if (!isStoredQuantity(quantity) || !isRecipeUnit(unit)) throw new Error('Invalid latest quantity');
  const key = quantityKey(userId, recipeId);
  const operation: QuantityUpdate = { quantity, unit, revision, state: 'pending' };
  const previous = quantityUpdates.get(key);
  if (previous && previous.revision > revision) return Promise.resolve();
  // A reader may still hold the prior operation while a newer write is in progress.
  if (previous) previous.state = 'skipped';
  quantityUpdates.set(key, operation);
  quantityReads.get(key)?.forEach((reader) => { reader.update = operation; });
  const isCurrent = () => quantityUpdates.get(key) === operation;

  return serializeWrite(userId, async () => {
    try {
      for (let attempt = 0; attempt < 2 && isCurrent(); attempt++) {
        try {
          const snapshot = await readSnapshot(userId);
          if (!isCurrent()) return;
          const result = readComplete(snapshot, userId, recipeId);
          if (result.status !== 'found' || result.recipe.unit !== unit || (result.recipe.quantityRevision ?? 0) !== revision) {
            operation.state = 'skipped';
            return;
          }
          if (result.recipe.latestQuantity !== quantity) {
            // TODO: Persist only the owner's latest quantity, with a production write-order guarantee.
            await AsyncStorage.setItem(storageKey(userId), JSON.stringify({
              ...snapshot,
              recipes: snapshot.recipes.map((entry) => entry === result.recipe
                ? { ...result.recipe, latestQuantity: quantity } : entry),
            } satisfies RecipeSnapshot));
          }
          if (isCurrent()) operation.state = 'saved';
          return;
        } catch {
          if (attempt === 1 && isCurrent()) {
            operation.state = 'failed';
            onFailure();
          }
        }
      }
    } finally {
      if (isCurrent()) quantityUpdates.delete(key);
    }
  });
}

let quantityOperationSequence = 0;

export function createRecipeQuantityOperation(
  id: string, unit: string, quantity: number, revision: number,
): RecipeQuantityOperation {
  const key = `quantity:${Date.now().toString(36)}:${Math.random().toString(36).slice(2)}:${++quantityOperationSequence}`;
  return { kind: 'quantity', id, key, unit, quantity, revision };
}

function isQuantityOperation(userId: string, operation: RecipeQuantityOperation) {
  return !!userId && typeof operation.id === 'string' && !!operation.id &&
    typeof operation.key === 'string' && !!operation.key &&
    isRecipeUnit(operation.unit) && isStoredQuantity(operation.quantity) &&
    Number.isSafeInteger(operation.revision) && operation.revision >= 0;
}

function hasQuantityReceipt(snapshot: RecipeSnapshot, userId: string, operation: RecipeQuantityOperation) {
  const records = snapshot.completedQuantities;
  if (!quantityLedgerIsReadable(records) || !records || !Object.hasOwn(records, operation.key)) return false;
  const receipt = records[operation.key];
  if (receipt?.id !== operation.id || receipt.unit !== operation.unit ||
      receipt.revision !== operation.revision || receipt.quantity !== operation.quantity) return false;

  const owners = snapshot.recipes.filter((entry) => entry.id === operation.id && entry.userId === userId);
  const [recipe] = owners;
  if (owners.length !== 1 || !recipe || !isCompleteRecipe(recipe)) return false;
  const revision = recipe.quantityRevision ?? 0;
  return revision > operation.revision ||
    (revision === operation.revision && recipe.unit === operation.unit && recipe.deletedAt === null);
}

function quantityLedgerIsReadable(records: RecipeSnapshot['completedQuantities']) {
  return records === undefined || (!!records && typeof records === 'object' && !Array.isArray(records));
}

function quantityLedgerCanProveAbsence(records: RecipeSnapshot['completedQuantities']) {
  return quantityLedgerIsReadable(records) && Object.entries(records ?? {}).every(([key, receipt]) =>
    !!key && !!receipt && typeof receipt.id === 'string' && !!receipt.id &&
    isRecipeUnit(receipt.unit) && isStoredQuantity(receipt.quantity) &&
    Number.isSafeInteger(receipt.revision) && receipt.revision >= 0);
}

export async function readRecipeQuantityEvidence(userId: string, operation: RecipeQuantityOperation) {
  if (!userId || typeof operation.key !== 'string' || !operation.key) return 'unknown' as const;
  const snapshot = await readSnapshot(userId);
  const records = snapshot.completedQuantities;
  if (!quantityLedgerIsReadable(records)) return 'unknown' as const;
  // Absence is usable only after a verified pre-write refusal for this exact invocation.
  if (!records || !Object.hasOwn(records, operation.key)) {
    return quantityLedgerCanProveAbsence(records) ? 'absent' as const : 'unknown' as const;
  }
  return isQuantityOperation(userId, operation) && hasQuantityReceipt(snapshot, userId, operation)
    ? 'confirmed-success' as const : 'unknown' as const;
}

export function attemptRecipeQuantity(userId: string, input: RecipeQuantityOperation, onPersistenceStart?: () => void) {
  const operation = { ...input };
  const { id, key, unit, revision, quantity } = operation;
  return serializeWrite(userId, async () => {
    if (!userId || typeof key !== 'string' || !key) {
      throw new RecipeWriteNotStartedError('Invalid quantity operation');
    }
    const snapshot = await readSnapshot(userId);
    const completed = snapshot.completedQuantities;
    if (!quantityLedgerIsReadable(completed)) throw new Error('Invalid quantity receipt ledger');
    if (completed && Object.hasOwn(completed, key)) {
      if (!isQuantityOperation(userId, operation) || !hasQuantityReceipt(snapshot, userId, operation)) {
        throw new Error('Invalid quantity replay');
      }
      // The receipt proves historical success. Read current data before using it.
      return { status: 'replayed' as const };
    }

    if (!isQuantityOperation(userId, operation)) return { status: 'not-started' as const };
    const result = readComplete(snapshot, userId, id);
    if (result.status !== 'found' || result.recipe.unit !== unit || (result.recipe.quantityRevision ?? 0) !== revision) {
      return { status: 'not-started' as const };
    }

    const next: RecipeSnapshot = {
      ...snapshot,
      recipes: snapshot.recipes.map((entry) => entry === result.recipe ? { ...result.recipe, latestQuantity: quantity } : entry),
      completedQuantities: { ...completed, [key]: { id, unit, revision, quantity } },
    };
    // TODO: Persist the owner's quantity and operation receipt in one production transaction.
    const pending = AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    try {
      onPersistenceStart?.();
    } finally {
      await pending;
    }
    return { status: 'saved' as const };
  });
}

export function recipeFingerprint(draft: RecipeDraft) {
  return JSON.stringify({
    name: draft.name.trim(),
    quantity: parseRecipeQuantity(draft.quantity) ?? draft.quantity,
    unit: draft.unit,
    ingredients: draft.ingredients.map(({ id, name, quantity, unit }) => ({
      id, name: name.trim(), quantity: parseRecipeQuantity(quantity) ?? quantity, unit,
    })),
  });
}

function findCompleted(snapshot: RecipeSnapshot, userId: string, key: string, fingerprint: string, sourceId?: string) {
  const completed = snapshot.completedCreates;
  if (!completed || !Object.hasOwn(completed, key)) return undefined;
  const result = completed[key];
  const recipe = snapshot.recipes.find(({ id, userId: owner }) => id === result.recipeId && owner === userId);
  if (!recipe || result.fingerprint !== fingerprint ||
      (result.sourceId !== undefined && (result.recipeId !== key || result.sourceId !== (sourceId ?? null)))) {
    throw new Error('Invalid create replay');
  }
  return recipe;
}

export function suggestRecipeName(recipes: readonly { name: string }[], name: string) {
  const normalize = (value: string) => value.trim().replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  const taken = new Set(recipes.map((entry) => normalize(entry.name)));
  let candidate = name;
  for (let suffix = 1; taken.has(normalize(candidate)); suffix++) {
    candidate = name + '（' + suffix + '）';
  }
  return candidate;
}

function availableName(snapshot: RecipeSnapshot, userId: string, name: string, exceptId?: string) {
  return suggestRecipeName(snapshot.recipes.filter((entry) =>
    entry.userId === userId && entry.deletedAt === null && entry.id !== exceptId), name);
}

// A deterministic business rejection reached before this invocation attempts to persist.
export class RecipeWriteNotStartedError extends Error {}

export class RecipeNameChangedError extends RecipeWriteNotStartedError {
  constructor(readonly suggestedName: string) {
    super('Approved recipe name is no longer available');
  }
}

function validateCreate(snapshot: RecipeSnapshot, userId: string, draft: RecipeDraft, sourceId?: string) {
  const source = sourceId === undefined ? undefined : snapshot.recipes.find((entry) =>
    entry.id === sourceId && entry.userId === userId && entry.deletedAt !== null);
  if ((sourceId !== undefined && !source) || !validRecipeDraft(draft, source?.name)) {
    throw new RecipeWriteNotStartedError('Invalid recipe draft or Save As source');
  }
}

export async function prepareRecipeCreate(userId: string, key: string, draft: RecipeDraft, sourceId?: string) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const completed = findCompleted(snapshot, userId, key, recipeFingerprint(draft), sourceId);
    if (completed) return { completed, name: completed.name };
    validateCreate(snapshot, userId, draft, sourceId);
    return { name: availableName(snapshot, userId, draft.name.trim()) };
  });
}

export function createRecipeWithResult(userId: string, key: string, draft: RecipeDraft, approvedName: string, sourceId?: string) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const fingerprint = recipeFingerprint(draft);
    const completed = findCompleted(snapshot, userId, key, fingerprint, sourceId);
    if (completed) return { recipe: completed, replayed: true as const };
    validateCreate(snapshot, userId, draft, sourceId);
    const suggestedName = availableName(snapshot, userId, draft.name.trim());
    if (suggestedName !== approvedName) throw new RecipeNameChangedError(suggestedName);

    const recipe: Recipe = {
      id: key,
      userId,
      name: approvedName,
      originalQuantity: Number(draft.quantity),
      latestQuantity: Number(draft.quantity),
      unit: draft.unit,
      createdAt: new Date().toISOString(),
      deletedAt: null,
      ingredients: draft.ingredients.map(({ id, name, quantity, unit }, sortOrder) => ({
        id, recipeId: key, name: name.trim(), quantity: Number(quantity), unit, sortOrder,
      })),
    };

    // TODO: Submit the recipe, ingredient order and idempotency key to the production API.
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify({
      ...snapshot,
      recipes: [...snapshot.recipes, recipe],
      completedCreates: { ...snapshot.completedCreates, [key]: { fingerprint, recipeId: recipe.id, sourceId: sourceId ?? null } },
    } satisfies RecipeSnapshot));
    return { recipe, replayed: false as const };
  });
}

export async function createRecipe(userId: string, key: string, draft: RecipeDraft, approvedName: string, sourceId?: string) {
  return (await createRecipeWithResult(userId, key, draft, approvedName, sourceId)).recipe;
}

function editTarget(snapshot: RecipeSnapshot, userId: string, id: string, key: string, draft: RecipeDraft) {
  const fingerprint = recipeFingerprint(draft);
  const completed = snapshot.completedUpdates;
  if (completed && Object.hasOwn(completed, key)) {
    const saved = completed[key];
    if (saved.recipeId !== id || saved.fingerprint !== fingerprint ||
        !snapshot.recipes.some((entry) => entry.userId === userId && entry.id === id)) {
      throw new Error('Invalid update replay');
    }
    return { status: 'saved' as const };
  }
  const result = readComplete(snapshot, userId, id);
  if (result.status === 'deleted') return { status: 'deleted' as const };
  if (result.status !== 'found' || !validRecipeDraft(draft, result.recipe.name)) {
    throw new RecipeWriteNotStartedError('Invalid recipe edit');
  }
  return { status: 'ready' as const, recipe: result.recipe, fingerprint,
    name: availableName(snapshot, userId, draft.name.trim(), id) };
}

export function prepareRecipeUpdate(userId: string, id: string, key: string, draft: RecipeDraft) {
  return serializeWrite(userId, async () => {
    const result = editTarget(await readSnapshot(userId), userId, id, key, draft);
    return result.status === 'ready' ? { status: result.status, name: result.name } : result;
  });
}

export function updateRecipe(userId: string, id: string, key: string, draft: RecipeDraft, approvedName: string) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const target = editTarget(snapshot, userId, id, key, draft);
    if (target.status !== 'ready') {
      return { status: target.status === 'saved' ? 'replayed' as const : 'deleted' as const };
    }
    if (target.name !== approvedName) throw new RecipeWriteNotStartedError('Approved recipe name is no longer available');

    const previous = target.recipe;
    const reset = previous.unit !== draft.unit;
    const originalQuantity = Number(draft.quantity);
    const recipe: Recipe = {
      ...previous,
      name: approvedName,
      originalQuantity,
      unit: draft.unit,
      latestQuantity: reset ? originalQuantity : previous.latestQuantity,
      quantityRevision: (previous.quantityRevision ?? 0) + (reset ? 1 : 0),
      ingredients: draft.ingredients.map(({ id: ingredientId, name, quantity, unit }, sortOrder) => ({
        id: ingredientId, recipeId: id, name: name.trim(), quantity: Number(quantity), unit, sortOrder,
      })),
    };

    // TODO: Replace this snapshot write with an atomic production update and operation record.
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify({
      ...snapshot,
      recipes: snapshot.recipes.map((entry) => entry === previous ? recipe : entry),
      completedUpdates: { ...snapshot.completedUpdates, [key]: { fingerprint: target.fingerprint, recipeId: id } },
    } satisfies RecipeSnapshot));
    if (reset) refreshQuantityReaders(userId, recipe);
    return { status: 'saved' as const, recipe };
  });
}

export type RecipeDeletionAttempt =
  | { status: 'saved'; recipes: RecipeIndexEntry[]; completeSnapshot?: Recipe[] }
  | { status: 'replayed'; recipes: RecipeIndexEntry[] }
  | { status: 'historical' | 'not-applied' };

export function attemptRecipeDeletion(
  userId: string, { id, key, revision, kind }: RecipeDeletionOperation,
): Promise<RecipeDeletionAttempt> {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const matches = snapshot.recipes.filter((entry) => entry.id === id && entry.userId === userId);
    if (matches.length > 1) throw new Error('Duplicate recipe ID');
    const [previous] = matches;
    if (!previous) return { status: 'not-applied' };
    if (!isCompleteRecipe(previous) ||
        (previous.deletedAt !== null && !Number.isFinite(Date.parse(previous.deletedAt)))) {
      throw new Error('Invalid recipe for deletion or restoration');
    }

    const deleting = kind === 'delete';
    const currentRevision = previous.deletionRevision ?? 0;
    const completed = snapshot.completedDeletions;
    if (completed && Object.hasOwn(completed, key)) {
      const saved = completed[key];
      if (saved.id !== id || saved.kind !== kind || saved.revision !== revision) {
        throw new Error('Invalid deletion replay');
      }
      if (currentRevision > revision + 1) return { status: 'historical' };
      if (currentRevision !== revision + 1 || (previous.deletedAt !== null) !== deleting) {
        throw new Error('Invalid deletion receipt revision');
      }
      refreshQuantityReaders(userId, previous);
      return { status: 'replayed', recipes: activeRecipes(snapshot, userId) };
    }
    if (revision !== currentRevision || (previous.deletedAt === null) !== deleting) return { status: 'not-applied' };

    const recipe: Recipe = {
      ...previous,
      name: deleting ? previous.name : availableName(snapshot, userId, previous.name, id),
      deletedAt: deleting ? new Date().toISOString() : null,
      deletionRevision: revision + 1,
      quantityRevision: (previous.quantityRevision ?? 0) + (deleting ? 1 : 0),
    };

    const next: RecipeSnapshot = {
      ...snapshot,
      recipes: snapshot.recipes.map((entry) => entry === previous ? recipe : entry),
      completedDeletions: { ...completed, [key]: { id, revision, kind } },
    };

    // TODO: Apply the owner's lifecycle transition and operation record in one production transaction.
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    refreshQuantityReaders(userId, recipe);
    let completeSnapshot: Recipe[] | undefined;
    if (!deleting) {
      try {
        completeSnapshot = completeActiveRecipes(next, userId);
      } catch {
        // An incomplete list still leaves a valid acknowledgement for the write.
      }
    }
    return { status: 'saved', recipes: activeRecipes(next, userId), completeSnapshot };
  });
}

export async function changeRecipeDeletion(userId: string, operation: RecipeDeletionOperation) {
  const result = await attemptRecipeDeletion(userId, operation);
  return result.status === 'saved' || result.status === 'replayed' ? result.recipes : null;
}
