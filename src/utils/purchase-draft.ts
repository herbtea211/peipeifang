import type { PurchaseList } from '@/types/purchase';
import type { Recipe } from '@/types/recipe';
import { isPurchaseQuantity, parseRecipeQuantity } from '@/utils/recipe-validation';

type Selection = { recipe: Recipe; amount: number };

export function hasOverlappingPurchaseIngredients(selections: Selection[]) {
  const names = selections.flatMap(({ recipe }) =>
    recipe.ingredients.map(({ name }) => name.trim().toLowerCase()));
  return new Set(names).size !== names.length;
}

export function buildProductPurchase(selections: Selection[], id: string, at: Date): PurchaseList | null {
  if (!id || !Number.isFinite(at.getTime()) || selections.length === 0 ||
      selections.some(({ recipe, amount }) => !isPurchaseQuantity(amount) ||
        recipe.deletedAt !== null || recipe.ingredients.length === 0 ||
        parseRecipeQuantity(String(recipe.originalQuantity)) === null) ||
      hasOverlappingPurchaseIngredients(selections)) return null;

  const date = [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, '0'),
    String(at.getDate()).padStart(2, '0'),
  ].join('/');

  return {
    id,
    name: `採購清單-${date}`,
    createdAt: at.toISOString(),
    items: selections.flatMap(({ recipe, amount }) => recipe.ingredients.map((ingredient) => ({
      id: JSON.stringify([recipe.id, ingredient.id]),
      name: ingredient.name,
      amount: ingredient.quantity * amount / recipe.originalQuantity,
      unit: ingredient.unit,
      checked: false,
    }))),
    products: selections.map(({ recipe, amount }) => ({
      id: recipe.id, name: recipe.name, amount, unit: recipe.unit,
    })),
  };
}
