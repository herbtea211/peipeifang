import { Tabs } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { RecipeUpdateNotice } from '@/components/recipe-update-notice';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { LightColors, Typography } from '@/constants/theme';
import { RecipeNoticeContext, type NotifyRecipe } from '@/hooks/recipe-notice-context';
import { useAuth } from '@/hooks/use-auth';
import { RecipeTabGuardContext, type RecipeTabGuard } from '@/hooks/recipe-tab-guard';
import { OpenBottomSheetContext, type BottomSheetOptions } from '@/hooks/use-bottom-sheet';

export default function MainTabsLayout() {
  const userId = useAuth().session?.user.id;
  return userId ? <UserTabs key={userId} /> : null;
}

function UserTabs() {
  const notice = useRef<NotifyRecipe>(null);
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const notify = useCallback<NotifyRecipe>((message, action) => {
    if (!active.current) return;
    let used = false;
    notice.current?.(message, action && {
      ...action,
      onPress: () => {
        if (!active.current || used) return;
        used = true;
        action.onPress();
      },
    });
  }, []);
  const [sheet, setSheet] = useState<{ content: ReactNode; options?: BottomSheetOptions } | null>(null);

  const openSheet = useCallback((content: ReactNode, options?: BottomSheetOptions) => {
    setSheet(content === null ? null : { content, options });
  }, []);
  const guard = useRef<RecipeTabGuard | null>(null);
  const readGuard = useRef<RecipeTabGuard | null>(null);
  const registerGuard = useCallback((next: RecipeTabGuard | null, readLock?: 'read' | 'release-read') => {
    if (readLock === 'read') readGuard.current = next;
    else if (readLock === 'release-read') {
      if (readGuard.current === next) readGuard.current = null;
    } else guard.current = next;
  }, []);

  return (
    <RecipeNoticeContext.Provider value={notify}>
      <RecipeTabGuardContext.Provider value={registerGuard}>
        <OpenBottomSheetContext.Provider value={openSheet}>
          <Tabs
            screenListeners={({ route, navigation }) => ({
              tabPress: (event) => {
                if (readGuard.current?.(() => {}) ||
                  (route.name !== 'recipes' && guard.current?.(() => navigation.navigate(route.name)))) {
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
      <RecipeUpdateNotice ref={notice} />
    </RecipeNoticeContext.Provider>
  );
}
