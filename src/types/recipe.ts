export type RecipeIndexEntry = {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  deletedAt: string | null;
};

export type IngredientDraft = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
};

export type RecipeDraft = Omit<IngredientDraft, 'id'> & { ingredients: IngredientDraft[] };

export type Recipe = RecipeIndexEntry & {
  originalQuantity: number;
  latestQuantity: number;
  unit: string;
  ingredients: (Omit<IngredientDraft, 'quantity'> & {
    quantity: number;
    recipeId: string;
    sortOrder: number;
  })[];
};

export type RecipeSnapshot = {
  recipes: RecipeIndexEntry[];
  completedCreates?: Record<string, { fingerprint: string; recipeId: string }>;
};
