import { RecipeForm } from '@/components/recipe-form';
import { useRecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { useAuth } from '@/hooks/use-auth';

export default function AddRecipe() {
  useRecipeDetailDestination();
  const userId = useAuth().session?.user.id;
  return userId ? <RecipeForm key={userId} userId={userId} /> : null;
}
