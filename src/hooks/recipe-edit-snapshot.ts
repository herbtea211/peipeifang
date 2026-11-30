import { createContext, type Dispatch, type SetStateAction } from 'react';

import type { Recipe } from '@/types/recipe';

export const RecipeEditSnapshot = createContext<{
  snapshot: Recipe | null;
  setSnapshot: Dispatch<SetStateAction<Recipe | null>>;
  copyDestination: string | null;
  setCopyDestination: Dispatch<SetStateAction<string | null>>;
}>({ snapshot: null, setSnapshot: () => {}, copyDestination: null, setCopyDestination: () => {} });
