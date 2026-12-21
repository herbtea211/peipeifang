import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthStart } from '@/components/auth-start';
import { AuthProvider, useAuth } from '@/hooks/use-auth';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { initializing, session, startupFailed, retryStartup } = useAuth();

  const [startupVisible, setStartupVisible] = useState(false);
  const revealStartup = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => {});
    setStartupVisible(true);
  }, []);

  if (initializing || !startupVisible) {
    return <AuthStart failed={startupFailed} onRetry={retryStartup} onReady={revealStartup} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Screen name="(starter)" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView>
      <ThemeProvider value={DefaultTheme}>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
