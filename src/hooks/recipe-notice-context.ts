import { createContext } from 'react';

export type NotifyRecipe = (message: string, action?: {
  label: string;
  onPress: () => void;
  cancelLabel?: string;
}) => void;

export const RecipeNoticeContext = createContext<NotifyRecipe>(() => {});
