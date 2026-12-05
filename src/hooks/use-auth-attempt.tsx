import { useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { LayoutSpacing, LightColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import type { MockSession } from '@/types/auth';
import { showNativeResultConfirmation } from '@/utils/alert';

const title = '尚未確認操作結果';
const label = '重新確認結果';

type SaveSession = (session: MockSession, onPersisted?: () => void) => Promise<boolean>;

export function useAuthAttempt() {
  const { signIn } = useAuth();
  const active = useRef(false);
  const retire = useRef<(() => void) | null>(null);
  const cancelPrompt = useRef<(() => void) | null>(null);
  const confirmationAction = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const disablePrevention = usePreventRemove(busy);

  useFocusEffect(useCallback(() => {
    active.current = true;
    setBusy(false);
    setShowConfirm(false);
    return () => {
      active.current = false;
      retire.current?.();
    };
  }, []));

  const isPending = () => retire.current !== null;
  async function run(task: (save: SaveSession, isCurrent: () => boolean) => Promise<void>, onError: () => void) {
    if (!active.current || retire.current) return;
    setBusy(true);

    let current = true;
    const isCurrent = () => current && active.current;
    function cancelAttempt() {
      if (retire.current !== cancelAttempt) return;
      current = false;
      retire.current = null;
      cancelPrompt.current?.();
      if (active.current) {
        setBusy(false);
        setShowConfirm(false);
      }
    }
    retire.current = cancelAttempt;
    function confirm(): Promise<boolean> {
      if (!isCurrent()) return Promise.resolve(false);
      try {
        Keyboard.dismiss();
      } catch {
        // Keyboard dismissal is optional for confirmation.
      }
      if (!isCurrent()) return Promise.resolve(false);
      return new Promise((resolve) => {
        let closeNative: (() => void) | undefined;
        function finish(accepted: boolean) {
          if (cancelPrompt.current !== cancel) return;
          closeNative?.();
          cancelPrompt.current = null;
          confirmationAction.current = null;
          if (!accepted) current = false;
          resolve(accepted);
        }
        const cancel = () => finish(false);
        cancelPrompt.current = cancel;

        if (Platform.OS === 'web') {
          const ask = () => {
            if (!isCurrent() || confirmationAction.current !== ask) return;
            let accepted = false;
            try {
              accepted = window.confirm(title + '\n\n' + label);
            } catch {
              // A blocked browser dialog still needs a reachable confirmation action.
            }
            setShowConfirm(!accepted);
            if (accepted) finish(true);
          };
          confirmationAction.current = ask;
          ask();
        } else {
          const canConfirm = () => isCurrent() && cancelPrompt.current === cancel;
          const accept = () => {
            if (!canConfirm()) return;
            setShowConfirm(false);
            finish(true);
          };
          confirmationAction.current = accept;
          setShowConfirm(true);
          closeNative = showNativeResultConfirmation(canConfirm, accept);
        }
      });
    }

    try {
      await task((session, onPersisted) => signIn(session, {
        isCurrent, confirm, beforePublish: disablePrevention, onPersisted,
        observeLateAcknowledgement: Platform.OS === 'web',
        cancelConfirmation: cancelAttempt,
      }), isCurrent);
    } catch {
      if (isCurrent()) onError();
    } finally {
      cancelAttempt();
    }
  }

  const status = busy ? (
    <View style={styles.status}>
      {showConfirm ? (
        <Button label={label} showLeftIcon={false} onPress={() => confirmationAction.current?.()} />
      ) : (
        <ActivityIndicator color={LightColors.primary} accessibilityLabel="確認操作結果中" />
      )}
    </View>
  ) : null;

  return { busy, isPending, run, status };
}

const styles = StyleSheet.create({
  status: { alignItems: 'center', paddingVertical: LayoutSpacing.sm },
});
