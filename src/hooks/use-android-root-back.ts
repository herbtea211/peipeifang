import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { AppState, BackHandler, Keyboard, Platform, ToastAndroid } from 'react-native';

const exitWindowMs = 2_000;

export function useAndroidRootBack(isBlocked: () => boolean) {
  const navigation = useNavigation();
  const latestIsBlocked = useRef(isBlocked);
  useLayoutEffect(() => {
    latestIsBlocked.current = isBlocked;
  }, [isBlocked]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;

    let armedUntil: number | null = null;
    const reset = () => { armedUntil = null; };
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') reset();
    });
    const keyboard = Keyboard.addListener('keyboardDidShow', reset);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused() || navigation.getState()?.index !== 0) {
        reset();
        return false;
      }
      if (Keyboard.isVisible()) {
        reset();
        Keyboard.dismiss();
        return true;
      }
      if (latestIsBlocked.current()) {
        reset();
        return true;
      }

      const now = performance.now();
      if (armedUntil !== null && now < armedUntil) {
        reset();
        BackHandler.exitApp();
      } else {
        armedUntil = now + exitWindowMs;
        ToastAndroid.show('再點一次返回就離開 App', ToastAndroid.SHORT);
      }
      return true;
    });

    return () => {
      back.remove();
      keyboard.remove();
      appState.remove();
    };
  }, [navigation]));
}
