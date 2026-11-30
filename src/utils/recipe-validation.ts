import { recipeUnits } from '@/constants/recipe-units';
import type { IngredientDraft, RecipeDraft } from '@/types/recipe';

export function validRecipeFields(fields: Omit<IngredientDraft, 'id'>, maxNameLength: number) {
  const name = fields.name.trim();
  const quantity = Number(fields.quantity);
  return name.length > 0 && name.length <= maxNameLength &&
    /^\d*(?:\.\d{1,3})?$/.test(fields.quantity) &&
    quantity >= 0.001 && quantity <= 999999.999 &&
    recipeUnits.some((group) => group.some(({ id }) => id === fields.unit));
}

export function validRecipeDraft(draft: RecipeDraft) {
  const ids = new Set(draft.ingredients.map(({ id }) => id));
  return validRecipeFields(draft, 30) && draft.ingredients.length > 0 &&
    ids.size === draft.ingredients.length &&
    draft.ingredients.every((item) => !!item.id && validRecipeFields(item, 20));
}
