import { Stack } from 'expo-router';
import { useState } from 'react';

import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';
import type { Recipe } from '@/types/recipe';

export const unstable_settings = { initialRouteName: 'index' };

export default function RecipesLayout() {
  const [snapshot, setSnapshot] = useState<Recipe | null>(null);
  const [copyDestination, setCopyDestination] = useState<string | null>(null);
  return (
    <RecipeEditSnapshot.Provider value={{ snapshot, setSnapshot, copyDestination, setCopyDestination }}>
      <Stack screenOptions={{ headerShown: false }} />
    </RecipeEditSnapshot.Provider>
  );
}
