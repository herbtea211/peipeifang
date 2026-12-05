import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MockSession, SocialProvider } from '@/types/auth';
import { waitForApi } from '@/utils/api-wait';

const sessionKey = 'peipeifang.mock-session';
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

export async function resolveMockSessionWrite(
  session: MockSession, { isCurrent, confirm, observeLateAcknowledgement = true, onPersisted, publish }: {
    isCurrent: () => boolean;
    confirm: () => Promise<boolean>;
    observeLateAcknowledgement?: boolean;
    onPersisted?: () => void;
    publish: (session: MockSession) => void;
  },
): Promise<boolean> {
  const attemptId = `${Date.now()}-${++attemptSequence}-${Math.random().toString(36).slice(2)}`;
  const payload = JSON.stringify({ version: 1, attemptId, session });
  let writeStarted = false;
  let persisted = false;
  let published = false;
  let conflict = false;
  let saved: MockSession | undefined;
  let checking: Promise<MockSession | undefined> | undefined;

  function markPersisted() {
    if (persisted) return;
    persisted = true;
    try {
      onPersisted?.();
    } catch {
      // A callback exception does not change the durable write result.
    }
  }

  async function readEvidence() {
    const record = parseSessionRecord(await AsyncStorage.getItem(sessionKey));
    if (!record || record.attemptId !== attemptId) return;
    const { user } = record.session;
    if (user.id !== session.user.id || user.provider !== session.user.provider || user.email !== session.user.email) {
      return 'conflict' as const;
    }
    return record.session;
  }

  function check() {
    if (!checking) {
      checking = (async () => {
        const result = await waitForApi(readEvidence());
        if (!isCurrent() || result.kind !== 'fulfilled') return;
        if (result.value === 'conflict') {
          conflict = true;
          return;
        }
        if (conflict || !result.value) return;
        markPersisted();
        saved = result.value;
        return saved;
      })().catch(() => undefined).finally(() => { checking = undefined; });
    }
    return checking;
  }

  const original = serializeSessionWrite(async () => {
    if (!isCurrent()) return;
    writeStarted = true;
    await AsyncStorage.setItem(sessionKey, payload);
    markPersisted();
  });

  function publishIfCurrent(confirmed: MockSession | undefined) {
    if (!isCurrent() || !confirmed || conflict) return false;
    try {
      publish(confirmed);
    } catch {
      // The provider runs its fallible navigation preparation before publishing.
      return false;
    }
    published = true;
    return true;
  }

  // Web retains read-only late ACK validation under its manual confirmation UI.
  // Native waits for the Alert action before any lookup for an unknown write.
  if (observeLateAcknowledgement) {
    void original.then(() => { if (isCurrent()) void check(); }, () => {});
  }
  try {
    const initial = await waitForApi(original).catch(() => undefined);
    if (!isCurrent()) return false;
    if (initial?.kind === 'fulfilled' && publishIfCurrent(saved ?? await check())) return true;

    while (isCurrent()) {
      const accepted = await Promise.resolve().then(confirm).catch(() => false);
      if (!isCurrent()) break;
      if (!accepted) {
        // Back off if a prompt adapter repeatedly fails before presenting.
        await new Promise<void>((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      if (conflict) continue;
      if (publishIfCurrent(saved ?? await check())) return true;
    }
    return false;
  } finally {
    if (writeStarted && !published && !isCurrent()) {
      // Cleanup stays ordered with subsequent writes and only removes this attempt.
      // For OTP, keep the challenge reserved until retirement has finished.
      await serializeSessionWrite(async () => {
        const evidence = await waitForApi(readEvidence());
        if (evidence.kind === 'fulfilled' && evidence.value && evidence.value !== 'conflict') {
          markPersisted();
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
  saveSession: (session: MockSession, onPersisted: () => void) => Promise<boolean | void>,
  now = Date.now(),
): Promise<string | undefined> {
  const challenge = challenges.get(email);
  if (!challenge || now >= challenge.expiresAt) return '驗證碼已過期，請重新取得';
  if (challenge.used) return '驗證碼已使用，請重新取得';
  if (challenge.saving) return '驗證正在進行，請稍候';
  if (code !== '123456') return '驗證碼錯誤';

  challenge.saving = true;
  try {
    const markUsed = () => { challenge.used = true; };
    const saved = await saveSession({ user: { id: `email:${email}`, email, provider: 'email' } }, markUsed);
    if (saved !== false) markUsed();
  } finally {
    challenge.saving = false;
  }
}

export function mockSocialLogin(provider: SocialProvider, outcome: 'success' | 'cancel' | 'failure' = 'success'): MockSession | null {
  if (outcome === 'cancel') return null;
  if (outcome === 'failure') throw new Error('第三方登入失敗，請重試。');
  return { user: { id: `mock:${provider}`, provider } };
}
