import { Stack } from 'expo-router';
import { useState } from 'react';

import { RecipeEditSnapshot } from '@/hooks/recipe-edit-snapshot';

export const unstable_settings = { initialRouteName: 'index' };

export default function RecipesLayout() {
  const [copyDestination, setCopyDestination] = useState<string | null>(null);
  return (
    <RecipeEditSnapshot.Provider value={{ copyDestination, setCopyDestination }}>
      <Stack screenOptions={{ headerShown: false }} />
    </RecipeEditSnapshot.Provider>
  );
}
