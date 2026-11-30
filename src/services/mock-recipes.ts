import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Recipe, RecipeDraft, RecipeIndexEntry, RecipeReadResult, RecipeSnapshot } from '@/types/recipe';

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

export async function listRecipes(userId: string): Promise<RecipeIndexEntry[]> {
  // TODO: Read the authenticated user's recipe index from the production API.
  const snapshot = await readSnapshot(userId);
  return snapshot.recipes
    .filter((entry) => entry.userId === userId && entry.deletedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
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
    !isRecipeUnit(recipe.unit) || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length) {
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
  state: 'pending' | 'saved' | 'failed' | 'skipped';
};

const quantityUpdates = new Map<string, QuantityUpdate>();
const quantityReads = new Map<string, Set<{ update?: QuantityUpdate }>>();

function quantityKey(userId: string, recipeId: string) {
  return JSON.stringify([userId, recipeId]);
}

export async function getRecipe(userId: string, id: string): Promise<RecipeReadResult> {
  const key = quantityKey(userId, id);
  const reader = { update: quantityUpdates.get(key) };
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
    const result = readComplete(snapshot, userId, id);
    if (result.status !== 'found') return result;

    const update = reader.update;
    const recipe = result.recipe;
    const matching = update?.unit === recipe.unit ? update : undefined;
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

export function updateLatestQuantity(
  userId: string, recipeId: string, unit: string, quantity: number, onFailure: () => void,
) {
  if (!isStoredQuantity(quantity) || !isRecipeUnit(unit)) throw new Error('Invalid latest quantity');
  const key = quantityKey(userId, recipeId);
  const operation: QuantityUpdate = { quantity, unit, state: 'pending' };
  const previous = quantityUpdates.get(key);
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
          if (result.status !== 'found' || result.recipe.unit !== unit) {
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
    quantity: Number(draft.quantity),
    unit: draft.unit,
    ingredients: draft.ingredients.map(({ id, name, quantity, unit }) => ({
      id, name: name.trim(), quantity: Number(quantity), unit,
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

function availableName(snapshot: RecipeSnapshot, userId: string, name: string) {
  const normalize = (value: string) => value.trim().replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  const taken = new Set(snapshot.recipes.filter((entry) => entry.userId === userId && entry.deletedAt === null)
    .map((entry) => normalize(entry.name)));
  let candidate = name;
  for (let suffix = 1; taken.has(normalize(candidate)); suffix++) {
    candidate = name + '（' + suffix + '）';
  }
  return candidate;
}

export async function prepareRecipeCreate(userId: string, key: string, draft: RecipeDraft) {
  if (!validRecipeDraft(draft)) throw new Error('Invalid recipe draft');
  return serializeWrite(userId, async () => {
    const snapshot = await readSnapshot(userId);
    const completed = findCompleted(snapshot, userId, key, recipeFingerprint(draft));
    return completed
      ? { completed, name: completed.name }
      : { name: availableName(snapshot, userId, draft.name.trim()) };
  });
}

export function createRecipe(userId: string, key: string, draft: RecipeDraft, approvedName: string) {
  return serializeWrite(userId, async () => {
    if (!validRecipeDraft(draft)) throw new Error('Invalid recipe draft');
    const snapshot = await readSnapshot(userId);
    const fingerprint = recipeFingerprint(draft);
    const completed = findCompleted(snapshot, userId, key, fingerprint);
    if (completed) return completed;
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
      recipes: [...snapshot.recipes, recipe],
      completedCreates: { ...snapshot.completedCreates, [key]: { fingerprint, recipeId: recipe.id } },
    } satisfies RecipeSnapshot));
    return recipe;
  });
}
