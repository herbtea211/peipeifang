import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavigationBar } from '@/components/ui/navigation-bar';
import { LightColors } from '@/constants/theme';

export function RecipeRoutePlaceholder({ title }: { title: string }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: LightColors.background }}>
      <NavigationBar
        title={title}
        leftIcon="chevron-left"
        leftIconAccessibilityLabel="返回配方"
        onLeftIconPress={() => router.canGoBack() ? router.back() : router.replace('/recipes')}
      />
    </SafeAreaView>
  );
}
