import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Recipe, RecipeDeletionOperation, RecipeDraft, RecipeIndexEntry, RecipeReadResult, RecipeSnapshot } from '@/types/recipe';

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

function activeRecipes(snapshot: RecipeSnapshot, userId: string): RecipeIndexEntry[] {
  return snapshot.recipes
    .filter((entry) => entry.userId === userId && entry.deletedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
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

function findCompleted(snapshot: RecipeSnapshot, userId: string, key: string, fingerprint: string) {
  const completed = snapshot.completedCreates;
  if (!completed || !Object.hasOwn(completed, key)) return undefined;
  const result = completed[key];
  const recipe = snapshot.recipes.find(({ id, userId: owner }) => id === result.recipeId && owner === userId);
  if (!recipe || result.fingerprint !== fingerprint) throw new Error('Invalid create replay');
  return recipe;
}

function availableName(snapshot: RecipeSnapshot, userId: string, name: string, exceptId?: string) {
  const normalize = (value: string) => value.trim().replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  const taken = new Set(snapshot.recipes.filter((entry) => entry.userId === userId && entry.deletedAt === null && entry.id !== exceptId)
    .map((entry) => normalize(entry.name)));
  let candidate = name;
  for (let suffix = 1; taken.has(normalize(candidate)); suffix++) {
    candidate = name + '（' + suffix + '）';
  }
  return candidate;
}

function validateCreate(snapshot: RecipeSnapshot, userId: string, draft: RecipeDraft, sourceId?: string) {
  const source = sourceId === undefined ? undefined : snapshot.recipes.find((entry) =>
    entry.id === sourceId && entry.userId === userId && entry.deletedAt !== null);
  if ((sourceId !== undefined && !source) || !validRecipeDraft(draft, source?.name)) {
    throw new Error('Invalid recipe draft or Save As source');
  }
}

export async function prepareRecipeCreate(userId: string, key: string, draft: RecipeDraft, sourceId?: string) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const completed = findCompleted(snapshot, userId, key, recipeFingerprint(draft));
    if (completed) return { completed, name: completed.name };
    validateCreate(snapshot, userId, draft, sourceId);
    return { name: availableName(snapshot, userId, draft.name.trim()) };
  });
}

export function createRecipe(userId: string, key: string, draft: RecipeDraft, approvedName: string, sourceId?: string) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const fingerprint = recipeFingerprint(draft);
    const completed = findCompleted(snapshot, userId, key, fingerprint);
    if (completed) return completed;
    validateCreate(snapshot, userId, draft, sourceId);
    if (availableName(snapshot, userId, draft.name.trim()) !== approvedName) {
      throw new Error('Approved recipe name is no longer available');
    }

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
      completedCreates: { ...snapshot.completedCreates, [key]: { fingerprint, recipeId: recipe.id } },
    } satisfies RecipeSnapshot));
    return recipe;
  });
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
    throw new Error('Invalid recipe edit');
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
    if (target.status !== 'ready') return target.status;
    if (target.name !== approvedName) throw new Error('Approved recipe name is no longer available');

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
    return 'saved' as const;
  });
}

export function changeRecipeDeletion(userId: string, { id, key, revision, kind }: RecipeDeletionOperation) {
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const matches = snapshot.recipes.filter((entry) => entry.id === id && entry.userId === userId);
    if (matches.length > 1) throw new Error('Duplicate recipe ID');
    const [previous] = matches;
    if (!previous) return null;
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
      if (currentRevision !== revision + 1 || (previous.deletedAt !== null) !== deleting) return null;
      refreshQuantityReaders(userId, previous);
      return activeRecipes(snapshot, userId);
    }
    if (revision !== currentRevision || (previous.deletedAt === null) !== deleting) return null;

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
    return activeRecipes(next, userId);
  });
}
