import { router, Tabs, useNavigationContainerRef, usePathname } from 'expo-router';
import { PlatformPressable } from 'expo-router/react-navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthAttemptOverlay } from '@/components/auth-attempt-overlay';
import { RecipeUpdateNotice } from '@/components/recipe-update-notice';
import { RecipeBackgroundRecovery } from '@/components/recipe-background-recovery';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { BorderRadius, BottomTabInset, LayoutSpacing, LightColors, Typography } from '@/constants/theme';
import { RecipeDetailHandoffContext, type RecipeDetailDestination } from '@/hooks/recipe-detail-handoff';
import { RecipeDataProvider, useRecipeData } from '@/hooks/recipe-data-context';
import { RecipeNoticeContext, type NotifyRecipe } from '@/hooks/recipe-notice-context';
import { RecipeOperationContext, type StartIndexDeletion } from '@/hooks/recipe-operation-context';
import { createRecipeOperationQueue } from '@/hooks/recipe-operation-queue';
import { useBackgroundRecipeDeletion } from '@/hooks/use-background-recipe-deletion';
import { logoutFailureMessage, useRecipeLogout } from '@/hooks/use-recipe-logout';
import { useAuth } from '@/hooks/use-auth';
import { RecipeTabGuardContext, type RecipeTabGuard } from '@/hooks/recipe-tab-guard';
import { BottomSheetContext, type BottomSheetOptions } from '@/hooks/use-bottom-sheet';
import type { RecipeDeletionOperation } from '@/types/recipe';

export default function MainTabsLayout() {
  const userId = useAuth().session?.user.id;
  return userId ? (
    <RecipeDataProvider key={userId} userId={userId}>
      <UserTabs userId={userId} />
    </RecipeDataProvider>
  ) : null;
}

function UserTabs({ userId }: { userId: string }) {
  const insets = useSafeAreaInsets();
  const { replaceRecipes } = useRecipeData();
  const navigation = useNavigationContainerRef();
  const getCurrentRoute = useCallback(() => navigation.getCurrentRoute() as
    { key: string; name: string; params?: { id?: unknown } } | undefined, [navigation]);
  const pathname = usePathname();
  const [queue] = useState(createRecipeOperationQueue);
  const notice = useRef<NotifyRecipe>(null);
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      queue.clear();
    };
  }, [queue]);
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
  const { backgroundLocked, isBackgroundLocked, recovery, run } = useBackgroundRecipeDeletion(userId, notify, replaceRecipes);
  const [sheet, setSheet] = useState<{ content: ReactNode; options?: BottomSheetOptions } | null>(null);
  const sheetBlocked = useRef(false);

  const guard = useRef<RecipeTabGuard | null>(null);
  const readGuard = useRef<RecipeTabGuard | null>(null);
  const handoff = useRef<{ destination: RecipeDetailDestination; finish?: () => void } | null>(null);
  const canStartLogout = useCallback((duringRefresh: boolean) => {
    const route = getCurrentRoute();
    return active.current && !sheetBlocked.current && !handoff.current && !isBackgroundLocked() &&
      !readGuard.current?.(() => {}) &&
      ((route?.name === 'index' && pathname === '/recipes' && (duringRefresh || !queue.isBusy())) ||
        (route?.name === 'purchase' && pathname === '/purchase' && !queue.isBusy()));
  }, [getCurrentRoute, isBackgroundLocked, pathname, queue]);
  const logout = useRecipeLogout(canStartLogout, queue.drain);
  const { isLocked: isLogoutLocked } = logout;
  const isOperationLocked = useCallback(() => isBackgroundLocked() || isLogoutLocked(), [isBackgroundLocked, isLogoutLocked]);

  const openSheet = useCallback((content: ReactNode, options?: BottomSheetOptions) => {
    if (content !== null && isOperationLocked()) return;
    if (content !== null) sheetBlocked.current = true;
    setSheet(content === null ? null : { content, options });
  }, [isOperationLocked]);
  const isSystemBackBlocked = useCallback(() => (
    sheetBlocked.current || !!readGuard.current?.(() => {}) || handoff.current !== null || isOperationLocked()
  ), [isOperationLocked]);
  const [deletionExit, setDeletionExit] = useState<{ key: string; finish: () => void } | null>(null);
  const ready = useCallback(() => (
    active.current && !sheetBlocked.current && !readGuard.current && !handoff.current && !isLogoutLocked()
  ), [isLogoutLocked]);
  const wake = useCallback(() => {
    queueMicrotask(() => { if (active.current) queue.setReady(ready); });
  }, [queue, ready]);
  useLayoutEffect(() => {
    sheetBlocked.current = sheet !== null;
    wake();
  }, [pathname, sheet, wake]);
  const begin = useCallback((destination: RecipeDetailDestination, finish?: () => void) => {
    handoff.current = { destination, finish };
  }, []);
  const complete = useCallback(({ name, id }: RecipeDetailDestination) => {
    const waiting = handoff.current;
    if (waiting?.destination.name !== name || waiting.destination.id !== id) return;
    handoff.current = null;
    waiting.finish?.();
    wake();
  }, [wake]);
  useEffect(() => {
    if (!deletionExit || !active.current) return;
    if (getCurrentRoute()?.key !== deletionExit.key) {
      setDeletionExit(null);
      deletionExit.finish();
      return;
    }
    begin({ name: 'index' }, () => {
      setDeletionExit(null);
      deletionExit.finish();
    });
    router.dismissTo('/recipes');
  }, [begin, deletionExit, getCurrentRoute]);
  const retarget = useCallback(({ name, id }: RecipeDetailDestination, next: RecipeDetailDestination) => {
    const waiting = handoff.current;
    if (waiting?.destination.name === name && waiting.destination.id === id) waiting.destination = next;
  }, []);
  const registerGuard = useCallback((next: RecipeTabGuard | null, readLock?: 'read' | 'release-read' | 'release') => {
    if (readLock === 'read') readGuard.current = next;
    else if (readLock === 'release-read') {
      if (readGuard.current === next) {
        readGuard.current = null;
        wake();
      }
    } else if (readLock === 'release') {
      if (guard.current === next) guard.current = null;
    } else guard.current = next;
  }, [wake]);

  const enqueueDeletion = useCallback(function enqueue(
    operation: RecipeDeletionOperation, retried: boolean, startIndex?: StartIndexDeletion,
  ) {
    if (!active.current) return;
    const identity = { ...operation };
    queue.enqueue((finish) => {
      if (startIndex?.(identity, retried, finish)) return;
      const route = getCurrentRoute();
      const openTarget = retried && identity.kind === 'delete' &&
        (route?.name === '[id]/index' || route?.name === '[id]/edit') &&
        route.params?.id === identity.id ? {
          isCurrent: () => getCurrentRoute()?.key === route.key,
          returnToIndex: () => new Promise<void>((finishExit) => {
            replaceRecipes(null);
            setDeletionExit({ key: route.key, finish: finishExit });
          }),
        } : undefined;
      void run(identity, retried, finish, (next, retry) => enqueue(next, retry, startIndex), openTarget);
    });
  }, [getCurrentRoute, queue, replaceRecipes, run]);

  return (
    <RecipeOperationContext.Provider value={{ acquire: queue.acquire, enqueueDeletion,
      acknowledgedDeletionRoute: deletionExit?.key ?? null, backgroundLocked, logoutLocked: logout.locked,
      isBackgroundLocked: isOperationLocked, isSystemBackBlocked,
      requestLogout: logout.request, publishIndexRead: logout.publishIndexRead }}>
      <RecipeNoticeContext.Provider value={notify}>
        <RecipeTabGuardContext.Provider value={registerGuard}>
          <RecipeDetailHandoffContext.Provider value={{ begin, complete, retarget }}>
            <BottomSheetContext.Provider value={{ open: openSheet, visible: sheet !== null }}>
              <Tabs
                screenListeners={({ route, navigation }) => ({
                  tabPress: (event) => {
                    const changingTabs = route.name === 'recipes'
                      ? getCurrentRoute()?.name === 'purchase'
                      : getCurrentRoute()?.name !== route.name;
                    if (isOperationLocked() || handoff.current !== null || readGuard.current?.(() => {}) ||
                      (changingTabs && guard.current?.(() => navigation.navigate(route.name)))) {
                      event.preventDefault();
                    }
                  },
                })}
                screenOptions={{
                  headerShown: false,
                  tabBarButton: Platform.OS === 'android' ? (props) => (
                    <PlatformPressable {...props} android_ripple={{ ...props.android_ripple, radius: 28 }} />
                  ) : undefined,
                  tabBarActiveTintColor: LightColors.primary,
                  tabBarInactiveTintColor: LightColors.mutedText,
                  tabBarLabelStyle: Typography.caption,
                  tabBarIcon: ({ color }) => (
                    <Image accessible={false} source={require('../../../assets/images/navigation/tab-list.png')}
                      style={[styles.tabIcon, { tintColor: color }]} />
                  ),
                  tabBarStyle: {
                    backgroundColor: LightColors.surface,
                    borderTopColor: LightColors.backgroundSelected,
                  },
                }}>
                <Tabs.Screen name="recipes" options={{ title: '配方' }} />
                <Tabs.Screen name="purchase" options={{ title: '採購' }} />
              </Tabs>
              <BottomSheet
                visible={sheet !== null}
                customHeader={sheet?.options?.customHeader}
                onShow={sheet?.options?.onShow}
                onClose={sheet?.options?.onRequestClose ?? (() => openSheet(null))}>
                {sheet?.content}
              </BottomSheet>
            </BottomSheetContext.Provider>
          </RecipeDetailHandoffContext.Provider>
        </RecipeTabGuardContext.Provider>
        <RecipeUpdateNotice ref={notice} />
        <RecipeBackgroundRecovery recovery={deletionExit && pathname === '/recipes' ? null : recovery} />
        {logout.working && <AuthAttemptOverlay terminal={false} />}
        {logout.toast > 0 && (
          <View pointerEvents="none" style={[styles.logoutToast, { bottom: insets.bottom + BottomTabInset + LayoutSpacing.lg }]}>
            <ThemedText accessibilityLiveRegion="polite">{logoutFailureMessage}</ThemedText>
          </View>
        )}
      </RecipeNoticeContext.Provider>
    </RecipeOperationContext.Provider>
  );
}

const styles = StyleSheet.create({
  tabIcon: { width: 18, height: 19 },
  logoutToast: {
    position: 'absolute', alignSelf: 'center',
    paddingHorizontal: LayoutSpacing.lg, paddingVertical: LayoutSpacing.sm,
    borderRadius: BorderRadius.xl, backgroundColor: LightColors.surface,
  },
});
