import { createContext, type Dispatch, type SetStateAction } from 'react';

export const RecipeEditSnapshot = createContext<{
  copyDestination: string | null;
  setCopyDestination: Dispatch<SetStateAction<string | null>>;
}>({ copyDestination: null, setCopyDestination: () => {} });
