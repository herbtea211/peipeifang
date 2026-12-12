import { createContext } from 'react';

export type RecipeTabGuard = (continueToTab: () => void) => boolean;
export const RecipeTabGuardContext = createContext<(guard: RecipeTabGuard | null, readLock?: 'read' | 'release-read' | 'release') => void>(() => {});
