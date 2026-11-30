import { createContext } from 'react';

export const RecipeNoticeContext = createContext<(message: string) => void>(() => {});
