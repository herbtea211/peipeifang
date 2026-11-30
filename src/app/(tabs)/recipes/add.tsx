import { RecipeForm } from '@/components/recipe-form';
import { useAuth } from '@/hooks/use-auth';

export default function AddRecipe() {
  const userId = useAuth().session?.user.id;
  return userId ? <RecipeForm key={userId} userId={userId} /> : null;
}
