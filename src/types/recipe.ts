export type RecipeIndexEntry = {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  deletedAt: string | null;
  deletionRevision?: number;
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
  quantityRevision?: number;
  unit: string;
  ingredients: (Omit<IngredientDraft, 'quantity'> & {
    quantity: number;
    recipeId: string;
    sortOrder: number;
  })[];
};

export type RecipeDeletionOperation = {
  id: string;
  key: string;
  revision: number;
  kind: 'delete' | 'restore';
};

export type RecipeResultOperation =
  | { kind: 'create'; key: string; fingerprint: string }
  | { kind: 'save-as'; key: string; fingerprint: string; sourceId: string }
  | { kind: 'update'; key: string; id: string; fingerprint: string }
  | RecipeDeletionOperation;

export type RecipeResultEvidence =
  | { status: 'confirmed-success'; kind: 'create' | 'save-as' | 'update'; recipeId: string }
  | { status: 'confirmed-success'; kind: 'delete' | 'restore'; recipeId: string; deletionRevision: number }
  | { status: 'unknown' };

export type RecipeSnapshot = {
  recipes: (Recipe | RecipeIndexEntry)[];
  completedCreates?: Record<string, { fingerprint: string; recipeId: string; sourceId?: string | null }>;
  completedDeletions?: Record<string, Omit<RecipeDeletionOperation, 'key'>>;
  completedUpdates?: Record<string, { fingerprint: string; recipeId: string }>;
};

export type RecipeReadResult =
  | { status: 'found'; recipe: Recipe; pendingQuantity?: number }
  | { status: 'missing' | 'forbidden' | 'deleted' };
