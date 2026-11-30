import { useLocalSearchParams } from 'expo-router';

import { RecipeRoutePlaceholder } from '@/components/recipe-route-placeholder';

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeRoutePlaceholder title={id} />;
}
