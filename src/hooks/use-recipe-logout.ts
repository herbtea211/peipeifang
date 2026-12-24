import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ToastAndroid } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { showAlert } from '@/utils/alert';

export const logoutFailureMessage = '登出失敗，請稍後再試';

export function useRecipeLogout(canStart: (duringRefresh: boolean) => boolean, onUnlocked: () => void) {
  const { signOut } = useAuth();
  const attempt = useRef<symbol | null>(null);
  const deferredRead = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<'idle' | 'confirming' | 'working'>('idle');
  const [toast, setToast] = useState(0);
  const disablePrevention = usePreventRemove(phase !== 'idle');
  const isLocked = useCallback(() => attempt.current !== null, []);

  useEffect(() => () => {
    attempt.current = null;
    deferredRead.current = null;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(0), 2000);
    return () => clearTimeout(timeout);
  }, [toast]);

  const publishIndexRead = useCallback((publish: () => void) => {
    if (attempt.current) deferredRead.current = publish;
    else publish();
  }, []);

  const request = useCallback((duringRefresh = false) => {
    if ((Platform.OS !== 'android' && Platform.OS !== 'ios') || attempt.current || !canStart(duringRefresh)) return;
    const token = Symbol();
    attempt.current = token;
    setPhase('confirming');
    let confirmed = false;

    function unlock() {
      if (attempt.current !== token) return;
      attempt.current = null;
      setPhase('idle');
      const publish = deferredRead.current;
      deferredRead.current = null;
      publish?.();
      onUnlocked();
    }

    const cancel = () => { if (!confirmed) unlock(); };
    try {
      showAlert('確定登出APP嗎？', undefined, [
        { text: '取消登出', style: 'cancel', onPress: cancel },
        { text: '確定', onPress: () => {
          if (attempt.current !== token || confirmed) return;
          if (!canStart(duringRefresh)) {
            unlock();
            return;
          }
          confirmed = true;
          let publishing = false;
          setToast(0);
          setPhase('working');
          void signOut(() => {
            if (attempt.current !== token) return;
            publishing = true;
            deferredRead.current = null;
            disablePrevention();
          }).then(() => {
            if (!publishing) unlock();
          }).catch(() => {
            if (attempt.current !== token) return;
            unlock();
            if (Platform.OS === 'android') ToastAndroid.show(logoutFailureMessage, ToastAndroid.SHORT);
            else setToast((version) => version + 1);
          });
        } },
      ], Platform.OS === 'android' ? { cancelable: true, onDismiss: cancel } : undefined);
    } catch {
      cancel();
    }
  }, [canStart, disablePrevention, onUnlocked, signOut]);

  return { request, publishIndexRead, isLocked, locked: phase !== 'idle', working: phase === 'working', toast };
}
