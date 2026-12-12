import { createContext } from 'react';

import type { RecipeDeletionOperation } from '@/types/recipe';

export type StartIndexDeletion = (operation: RecipeDeletionOperation, retried: boolean, finish: () => void) => boolean;

export const RecipeOperationContext = createContext({
  acquire: (): (() => void) | undefined => undefined,
  enqueueDeletion: (_operation: RecipeDeletionOperation, _retried: boolean, _startIndex?: StartIndexDeletion) => {},
  backgroundLocked: false,
  acknowledgedDeletionRoute: null as string | null,
  isBackgroundLocked: (): boolean => false,
  isSystemBackBlocked: (): boolean => false,
});
