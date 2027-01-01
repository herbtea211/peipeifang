import { useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { AuthAttemptOverlay } from '@/components/auth-attempt-overlay';
import { useAuth } from '@/hooks/use-auth';
import type { MockSignInResult } from '@/services/mock-auth';
import type { MockSession } from '@/types/auth';

type SaveSession = (session: MockSession, onPersisted?: () => void) => Promise<MockSignInResult>;

export function useAuthAttempt() {
  const { isSignInBlocked, signIn, terminalSignIn } = useAuth();
  const active = useRef(false);
  const retire = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'unknown'>('idle');
  const busy = phase !== 'idle' || terminalSignIn;
  const disablePrevention = usePreventRemove(busy);

  useFocusEffect(useCallback(() => {
    active.current = true;
    setPhase('idle');
    return () => {
      active.current = false;
      retire.current?.();
    };
  }, []));

  const isPending = () => retire.current !== null || isSignInBlocked();

  async function run(task: (save: SaveSession, isCurrent: () => boolean) => Promise<void>, onError: () => void) {
    if (!active.current || isPending()) return;
    let unknown = false;
    const isCurrent = () => active.current && retire.current === cancelAttempt;
    function cancelAttempt() {
      if (retire.current !== cancelAttempt) return;
      retire.current = null;
      if (active.current) setPhase('idle');
    }
    retire.current = cancelAttempt;
    setPhase('loading');

    try {
      Keyboard.dismiss();
      await task(async (session, onPersisted) => {
        const result = await signIn(session, {
          isCurrent, beforePublish: disablePrevention, onPersisted, cancel: cancelAttempt,
        });
        if (result === 'unknown' && isCurrent()) {
          unknown = true;
          setPhase('unknown');
        }
        return result;
      }, isCurrent);
    } catch {
      if (isCurrent() && !unknown) {
        cancelAttempt();
        onError();
      }
    } finally {
      if (!unknown) cancelAttempt();
    }
  }

  const status = busy ? <AuthAttemptOverlay terminal={phase === 'unknown' || terminalSignIn} /> : null;
  return { busy, isPending, run, status };
}
