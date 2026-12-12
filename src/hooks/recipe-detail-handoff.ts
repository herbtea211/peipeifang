import { useIsFocused, useRoute } from 'expo-router';
import { createContext, useContext, useLayoutEffect } from 'react';

export type RecipeDetailDestination = { name: string; id?: string };

export const RecipeDetailHandoffContext = createContext({
  begin: (_destination: RecipeDetailDestination, _finish?: () => void) => {},
  complete: (_destination: RecipeDetailDestination) => {},
  retarget: (_from: RecipeDetailDestination, _to: RecipeDetailDestination) => {},
});

const readyImmediately = () => true;

export function useRecipeDetailDestination(ready = readyImmediately) {
  const { complete } = useContext(RecipeDetailHandoffContext);
  const { name, params } = useRoute();
  const focused = useIsFocused();

  useLayoutEffect(() => {
    if (focused && ready()) {
      const id = params && 'id' in params && typeof params.id === 'string' ? params.id : undefined;
      complete({ name, id });
    }
  });
}
