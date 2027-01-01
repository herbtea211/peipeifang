import { recipeUnits } from '@/constants/recipe-units';
import type { IngredientDraft, RecipeDraft } from '@/types/recipe';

export function canEnterRecipeQuantity(input: string) {
  return /^\d*(?:\.\d?)?$/.test(input);
}

// Existing persisted quantities and untouched draft values may have three decimal places.
export function parseRecipeQuantity(input: string) {
  const value = Number(input);
  return /^\d*(?:\.\d{1,3})?$/.test(input) && value >= 0.001 && value <= 999999.999
    ? value : null;
}

export function isPurchaseQuantity(value: number) {
  return value >= 0.1 && value <= 999.9 && Number.isInteger(value * 10);
}

export function isRecipeUnit(value: unknown): value is string {
  return recipeUnits.some((group) => group.some(({ id }) => id === value));
}

export function validRecipeFields(fields: Omit<IngredientDraft, 'id'>, maxNameLength: number) {
  const name = fields.name.trim();
  return name.length > 0 && name.length <= maxNameLength &&
    parseRecipeQuantity(fields.quantity) !== null && isRecipeUnit(fields.unit);
}

export function validRecipeDraft(draft: RecipeDraft, originalName?: string) {
  const ids = new Set(draft.ingredients.map(({ id }) => id));
  const maxNameLength = draft.name === originalName ? Math.max(30, originalName.length) : 30;
  return validRecipeFields(draft, maxNameLength) && draft.ingredients.length > 0 &&
    ids.size === draft.ingredients.length &&
    draft.ingredients.every((item) => !!item.id && validRecipeFields(item, 20));
}
