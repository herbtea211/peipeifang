import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Recipe, RecipeDraft, RecipeIndexEntry, RecipeSnapshot } from '@/types/recipe';

import { validRecipeDraft } from '@/utils/recipe-validation';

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
  return { recipes: snapshot.recipes, completedCreates: snapshot.completedCreates };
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
