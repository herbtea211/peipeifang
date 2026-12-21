import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useReadRound } from '@/hooks/use-read-round';
import { clearMockSession, readStoredSession, resolveMockSessionWrite, type MockSignInResult } from '@/services/mock-auth';
import type { MockSession } from '@/types/auth';

type SignInOptions = {
  isCurrent: () => boolean;
  beforePublish: () => void;
  cancel: () => void;
  onPersisted?: () => void;
};

const AuthContext = createContext<{
  initializing: boolean;
  startupFailed: boolean;
  isSignInBlocked: () => boolean;
  terminalSignIn: boolean;
  retryStartup: () => void;
  session: MockSession | null;
  verificationEmail: string | null;
  setVerificationEmail: (email: string | null) => void;
  signIn: (session: MockSession, options: SignInOptions) => Promise<MockSignInResult>;
  signOut: () => Promise<void>;
} | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MockSession | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [terminalSignIn, setTerminalSignIn] = useState(false);

  const { status, start } = useReadRound({
    load: readStoredSession,
    accept: setSession,
    initiallyLoading: true,
  });
  useEffect(() => { void start(); }, [start]);

  const owner = useRef<{ isCurrent?: () => boolean; cancel?: () => void } | null>(null);
  const mounted = useRef(false);
  const signedIn = useRef(false);
  const signInBlocked = useRef(false);
  const isSignInBlocked = () => signInBlocked.current;
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      owner.current?.cancel?.();
      owner.current = null;
    };
  }, []);

  async function signIn(nextSession: MockSession, options: SignInOptions) {
    if (!mounted.current || status !== 'ready' || signInBlocked.current || signedIn.current || session ||
        !options.isCurrent()) return 'inactive' as const;
    if (owner.current && owner.current.isCurrent?.() !== false) return 'inactive' as const;
    const attempt = { isCurrent: options.isCurrent, cancel: options.cancel };
    owner.current = attempt;
    const isCurrent = () => mounted.current && owner.current === attempt && options.isCurrent();
    try {
      const result = await resolveMockSessionWrite(nextSession, {
        ...options,
        isCurrent,
        publish: (confirmed) => {
          options.beforePublish();
          signedIn.current = true;
          setSession(confirmed);
          setVerificationEmail(null);
        },
      });
      if (result === 'unknown' && isCurrent()) {
        signInBlocked.current = true;
        setTerminalSignIn(true);
      }
      return result;
    } finally {
      if (owner.current === attempt) owner.current = null;
    }
  }

  async function signOut() {
    owner.current?.cancel?.();
    const attempt = {};
    owner.current = attempt;
    try {
      await clearMockSession();
      if (!mounted.current || owner.current !== attempt) return;
      signedIn.current = false;
      setSession(null);
      setVerificationEmail(null);
    } finally {
      if (owner.current === attempt) owner.current = null;
    }
  }

  return <AuthContext.Provider value={{
    initializing: status !== 'ready',
    startupFailed: status === 'failed',
    isSignInBlocked,
    terminalSignIn,
    retryStartup: start,
    session, verificationEmail, setVerificationEmail, signIn, signOut,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider is required.');
  return auth;
}
