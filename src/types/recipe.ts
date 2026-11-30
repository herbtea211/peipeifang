export type RecipeIndexEntry = {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  deletedAt: string | null;
};

export type RecipeSnapshot = {
  recipes: RecipeIndexEntry[];
};
