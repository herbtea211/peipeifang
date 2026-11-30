import AsyncStorage from '@react-native-async-storage/async-storage';

import type { RecipeIndexEntry, RecipeSnapshot } from '@/types/recipe';

function isIndexEntry(value: unknown): value is RecipeIndexEntry {
  if (!value || typeof value !== 'object') return false;

  const entry = value as Partial<RecipeIndexEntry>;
  return typeof entry.id === 'string' && typeof entry.userId === 'string' &&
    typeof entry.name === 'string' && typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt)) &&
    (entry.deletedAt === null || typeof entry.deletedAt === 'string');
}

export async function listRecipes(userId: string): Promise<RecipeIndexEntry[]> {
  // TODO: Read the authenticated user's recipe index from the production API.
  const raw = await AsyncStorage.getItem(`peipeifang.recipes.v1.${encodeURIComponent(userId)}`);
  if (raw === null) return [];

  const snapshot = JSON.parse(raw) as Partial<RecipeSnapshot> | null;
  if (!Array.isArray(snapshot?.recipes) || !snapshot.recipes.every(isIndexEntry)) {
    throw new Error('Invalid recipe snapshot');
  }

  return snapshot.recipes
    .filter((entry) => entry.userId === userId && entry.deletedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
