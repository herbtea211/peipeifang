import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

import type { Recipe } from '@/types/recipe';

type RecipeData = {
  recipes: Recipe[] | null;
  readCachedRecipes: () => Recipe[] | null;
  replaceRecipes: (recipes: Recipe[] | null) => void;
  upsertRecipe: (recipe: Recipe) => void;
  addedRecipeVersion: number;
  markRecipeAdded: () => void;
};

const RecipeDataContext = createContext<RecipeData | null>(null);

export function RecipeDataProvider({ children, userId }: { children: ReactNode; userId: string }) {
  const current = useRef<Recipe[] | null>(null);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [addedRecipeVersion, setAddedRecipeVersion] = useState(0);
  const markRecipeAdded = useCallback(() => setAddedRecipeVersion((version) => version + 1), []);
  const readCachedRecipes = useCallback(() => current.current, []);
  const replaceRecipes = useCallback((next: Recipe[] | null) => {
    if (next?.some((recipe) => recipe.userId !== userId || recipe.deletedAt !== null)) return;
    current.current = next;
    setRecipes(next);
  }, [userId]);
  const upsertRecipe = useCallback((recipe: Recipe) => {
    const currentRecipes = current.current;
    if (!currentRecipes || recipe.userId !== userId || recipe.deletedAt !== null) return;
    const next = currentRecipes.some(({ id }) => id === recipe.id)
      ? currentRecipes.map((current) => current.id === recipe.id ? recipe : current)
      : [...currentRecipes, recipe];
    replaceRecipes(next.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, [replaceRecipes, userId]);

  return (
    <RecipeDataContext.Provider value={{
      recipes, readCachedRecipes, replaceRecipes, upsertRecipe, addedRecipeVersion, markRecipeAdded,
    }}>
      {children}
    </RecipeDataContext.Provider>
  );
}

export function useRecipeData() {
  const data = useContext(RecipeDataContext);
  if (!data) throw new Error('RecipeDataProvider is required.');
  return data;
}
