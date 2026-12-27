import type { PurchaseList } from '@/types/purchase';
import type { Recipe } from '@/types/recipe';
import { parseRecipeQuantity } from '@/utils/recipe-validation';

export function buildSingleProductPurchase(recipe: Recipe, amount: number, id: string, at: Date): PurchaseList | null {
  if (!id || !Number.isFinite(at.getTime()) || parseRecipeQuantity(String(amount)) === null ||
      recipe.deletedAt !== null || recipe.ingredients.length === 0 ||
      parseRecipeQuantity(String(recipe.originalQuantity)) === null) return null;

  const names = recipe.ingredients.map(({ name }) => name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return null;

  const date = [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, '0'),
    String(at.getDate()).padStart(2, '0'),
  ].join('/');

  return {
    id,
    name: `採購清單-${date}`,
    createdAt: at.toISOString(),
    items: recipe.ingredients.map((ingredient) => ({
      id: ingredient.id,
      name: ingredient.name,
      amount: ingredient.quantity * amount / recipe.originalQuantity,
      unit: ingredient.unit,
      checked: false,
    })),
    products: [{ id: recipe.id, name: recipe.name, amount, unit: recipe.unit }],
  };
}
