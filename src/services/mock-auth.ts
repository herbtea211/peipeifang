import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MockSession, SocialProvider } from '@/types/auth';
import { waitForApi } from '@/utils/api-wait';

const sessionKey = 'peipeifang.mock-session';
export type MockSignInResult = 'signed-in' | 'inactive' | 'unknown';
let sessionWrites = Promise.resolve();
let attemptSequence = 0;

function serializeSessionWrite<T>(write: () => Promise<T>) {
  const result = sessionWrites.then(write);
  sessionWrites = result.then(() => undefined, () => undefined);
  return result;
}

function parseSessionRecord(raw: string | null): { session: MockSession; attemptId?: string } | null {
  if (raw === null) return null;
  try {
    const record = JSON.parse(raw);
    if (record?.version !== undefined && record.version !== 1) return null;
    const session: MockSession | null = record?.version === 1 ? record.session : record;
    const user = session?.user;
    if (session && typeof user?.id === 'string' && user.id.trim() &&
      (user.provider === 'apple' || user.provider === 'google' ||
        (user.provider === 'email' && typeof user.email === 'string' && user.email.trim()))) {
      if (record.version === 1 && (typeof record.attemptId !== 'string' || !record.attemptId)) return null;
      return { session, attemptId: record.version === 1 ? record.attemptId : undefined };
    }
  } catch {
    // A successfully read but malformed record has no valid mock session.
  }
  return null;
}

export async function readStoredSession() {
  return parseSessionRecord(await AsyncStorage.getItem(sessionKey))?.session ?? null;
}

export function clearMockSession() {
  return serializeSessionWrite(() => AsyncStorage.removeItem(sessionKey));
}

export async function confirmMockSessionClear(session: MockSession): Promise<void> {
  try {
    await clearMockSession();
    return;
  } catch (error) {
    // A rejected acknowledgement alone does not prove the Session is still present.
    for (let check = 0; check < 2; check++) {
      const evidence = await waitForApi(Promise.resolve().then(() => AsyncStorage.getItem(sessionKey)), 2000);
      if (evidence.kind !== 'fulfilled') continue;
      if (evidence.value === null) return;
      const stored = parseSessionRecord(evidence.value)?.session.user;
      const { user } = session;
      if (stored?.id === user.id && stored.provider === user.provider && stored.email === user.email) {
        throw error;
      }
    }

    // The pending outcome must not release the interaction lock or resend the clear.
    return new Promise<void>(() => {});
  }
}

export async function resolveMockSessionWrite(
  session: MockSession, { isCurrent, onPersisted, publish }: {
    isCurrent: () => boolean;
    onPersisted?: () => void;
    publish: (session: MockSession) => void;
  },
): Promise<MockSignInResult> {
  const attemptId = `${Date.now()}-${++attemptSequence}-${Math.random().toString(36).slice(2)}`;
  const payload = JSON.stringify({ version: 1, attemptId, session });
  let writeStarted = false;
  let preserved = false;
  let published = false;
  let conflictingEvidence = false;

  async function readEvidence() {
    const record = parseSessionRecord(await AsyncStorage.getItem(sessionKey));
    if (!record || record.attemptId !== attemptId) return;
    const { user } = record.session;
    if (user.id !== session.user.id || user.provider !== session.user.provider || user.email !== session.user.email) {
      return 'conflict' as const;
    }
    return record.session;
  }

  const original = serializeSessionWrite(async () => {
    if (preserved || !isCurrent()) return;
    writeStarted = true;
    await AsyncStorage.setItem(sessionKey, payload);
    return session;
  });
  const acknowledged = new Promise<MockSession>((resolve) => {
    void original.then((written) => { if (written) resolve(written); }, () => {});
  });

  function publishConfirmed(confirmed: MockSession): MockSignInResult {
    try {
      onPersisted?.();
      publish(confirmed);
      published = true;
      return 'signed-in';
    } catch {
      preserved = true;
      return 'unknown';
    }
  }

  try {
    const initial = await waitForApi(original, 3000);
    if (!isCurrent()) return 'inactive';
    if (initial.kind === 'fulfilled' && initial.value) return publishConfirmed(initial.value);

    for (let query = 0; query < 2; query++) {
      const lookup = readEvidence();
      const confirmation = conflictingEvidence ? lookup : Promise.race([lookup, acknowledged]);
      const result = await waitForApi(confirmation, 2000);
      if (!isCurrent()) return 'inactive';
      if (result.kind === 'fulfilled' && result.value === 'conflict') conflictingEvidence = true;
      const confirmed = result.kind === 'fulfilled' && result.value !== 'conflict' ? result.value : undefined;
      if (!conflictingEvidence && confirmed) return publishConfirmed(confirmed);
    }

    // Terminal Unknown retains the original storage outcome for Startup.
    preserved = true;
    return 'unknown';
  } finally {
    if (writeStarted && !preserved && !published && !isCurrent()) {
      // Other invalidations retain the existing attempt-specific cleanup.
      await serializeSessionWrite(async () => {
        const evidence = await waitForApi(readEvidence());
        if (evidence.kind === 'fulfilled' && evidence.value && evidence.value !== 'conflict') {
          onPersisted?.();
          await AsyncStorage.removeItem(sessionKey);
        }
      }).catch(() => undefined);
    }
  }
}
const challenges = new Map<string, { expiresAt: number; resendAt: number; used: boolean; saving: boolean }>();
const otpLifetime = 15 * 60 * 1000;
const resendDelay = 15 * 1000;

export function requestOtp(email: string, now = Date.now()) {
  const existing = challenges.get(email);
  if (existing && (existing.saving || existing.resendAt > now)) return null;

  const challenge = { expiresAt: now + otpLifetime, resendAt: now + resendDelay, used: false, saving: false };
  challenges.set(email, challenge);
  return challenge;
}

export function getOtpChallenge(email: string) {
  return challenges.get(email);
}

export async function verifyOtp(
  email: string,
  code: string,
  saveSession: (session: MockSession, onPersisted: () => void) => Promise<MockSignInResult>,
  now = Date.now(),
): Promise<string | undefined> {
  const challenge = challenges.get(email);
  if (!challenge || now >= challenge.expiresAt) return '驗證碼已過期，請重新取得';
  if (challenge.used) return '驗證碼已使用，請重新取得';
  if (challenge.saving) return '驗證正在進行，請稍候';
  if (code !== '123456') return '驗證碼錯誤';

  challenge.saving = true;
  let keepReservation = false;
  try {
    const markUsed = () => { challenge.used = true; };
    const result = await saveSession({ user: { id: `email:${email}`, email, provider: 'email' } }, markUsed);
    keepReservation = result === 'unknown';
    if (result === 'signed-in') markUsed();
  } finally {
    if (!keepReservation) challenge.saving = false;
  }
}

export function mockSocialLogin(provider: SocialProvider, outcome: 'success' | 'cancel' | 'failure' = 'success'): MockSession | null {
  if (outcome === 'cancel') return null;
  if (outcome === 'failure') throw new Error('第三方登入失敗，請重試。');
  return { user: { id: `mock:${provider}`, provider } };
}
