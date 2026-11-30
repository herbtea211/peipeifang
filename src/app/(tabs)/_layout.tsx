import { Tabs } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { LightColors, Typography } from '@/constants/theme';
import { RecipeTabGuardContext, type RecipeTabGuard } from '@/hooks/recipe-tab-guard';
import { OpenBottomSheetContext, type BottomSheetOptions } from '@/hooks/use-bottom-sheet';

export default function MainTabsLayout() {
  const [sheet, setSheet] = useState<{ content: ReactNode; options?: BottomSheetOptions } | null>(null);

  const openSheet = useCallback((content: ReactNode, options?: BottomSheetOptions) => {
    setSheet(content === null ? null : { content, options });
  }, []);
  const guard = useRef<RecipeTabGuard | null>(null);
  const registerGuard = useCallback((next: RecipeTabGuard | null) => { guard.current = next; }, []);

  return (
    <RecipeTabGuardContext.Provider value={registerGuard}>
      <OpenBottomSheetContext.Provider value={openSheet}>
        <Tabs
          screenListeners={({ route, navigation }) => ({
            tabPress: (event) => {
              if (route.name !== 'recipes' && guard.current?.(() => navigation.navigate(route.name))) {
                event.preventDefault();
              }
            },
          })}
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: LightColors.primary,
            tabBarInactiveTintColor: LightColors.mutedText,
            tabBarLabelStyle: Typography.caption,
            tabBarIcon: () => null,
            tabBarStyle: {
              backgroundColor: LightColors.backgroundElement,
              borderTopColor: LightColors.backgroundSelected,
            },
          }}>
          <Tabs.Screen name="recipes" options={{ title: '配方' }} />
          <Tabs.Screen name="purchase" options={{ title: '採購' }} />
        </Tabs>
        <BottomSheet
          visible={sheet !== null}
          customHeader={sheet?.options?.customHeader}
          onClose={sheet?.options?.onRequestClose ?? (() => setSheet(null))}>
          {sheet?.content}
        </BottomSheet>
      </OpenBottomSheetContext.Provider>
    </RecipeTabGuardContext.Provider>
  );
}
