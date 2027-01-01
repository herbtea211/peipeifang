import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, Promise, setTimeout, clearTimeout, require: (name) => dependencies[name] });
  return exports;
}

function auth(t, storage) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const api = load('../src/utils/api-wait.ts', { '@/constants/api': { API_TIMEOUT_MS: 5000 } });
  return load('../src/services/mock-auth.ts', {
    '@/utils/api-wait': api,
    '@react-native-async-storage/async-storage': storage,
  });
}

const session = { user: { id: 'mock:apple', provider: 'apple' } };
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('confirmed sign out does not reread storage', async (t) => {
  let clears = 0;
  const service = auth(t, {
    removeItem: async () => { clears++; },
    getItem: async () => assert.fail('acknowledged clear needs no confirmation read'),
  });
  await service.confirmMockSessionClear(session);
  assert.equal(clears, 1);
});

test('rejected sign out distinguishes a retained Session from a lost acknowledgement', async (t) => {
  const failure = new Error('clear rejected');
  let stored = JSON.stringify(session);
  let clears = 0;
  const service = auth(t, {
    removeItem: async () => { clears++; throw failure; },
    getItem: async () => stored,
  });
  await assert.rejects(service.confirmMockSessionClear(session), (error) => error === failure);
  stored = null;
  await service.confirmMockSessionClear(session);
  assert.equal(clears, 2);
});

test('unconfirmed sign out does not resend the clear or report a definitive error', async (t) => {
  let clears = 0;
  let checks = 0;
  let settled = false;
  const service = auth(t, {
    removeItem: async () => { clears++; throw new Error('clear rejected'); },
    getItem: async () => { checks++; throw new Error('read unavailable'); },
  });
  void service.confirmMockSessionClear(session).then(
    () => { settled = true; },
    () => { settled = true; },
  );
  await flush();
  assert.equal(clears, 1);
  assert.equal(checks, 2);
  assert.equal(settled, false);
});

test('direct acknowledgement publishes without a result read', async (t) => {
  const stored = [];
  const published = [];
  const service = auth(t, {
    setItem: async (_key, value) => { stored.push(JSON.parse(value)); },
    getItem: async () => assert.fail('acknowledged writes do not read again'),
  });
  assert.equal(await service.resolveMockSessionWrite(session, {
    isCurrent: () => true, publish: (value) => published.push(value),
  }), 'signed-in');
  assert.equal(stored.length, 1);
  assert.equal(published[0], session);
});

test('late acknowledgement ends a still-pending confirmation immediately', async (t) => {
  const write = Promise.withResolvers();
  const read = Promise.withResolvers();
  let reads = 0;
  let published = 0;
  const service = auth(t, {
    setItem: () => write.promise,
    getItem: () => { reads++; return read.promise; },
  });
  const result = service.resolveMockSessionWrite(session, { isCurrent: () => true, publish: () => { published++; } });
  t.mock.timers.tick(2999);
  await flush();
  assert.equal(reads, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(reads, 1);
  write.resolve();
  assert.equal(await result, 'signed-in');
  read.resolve(null);
  await flush();
  assert.equal(published, 1);
});

test('Unknown stops after 3+2+2 and preserves late persistence and OTP reservation', async (t) => {
  const write = Promise.withResolvers();
  let stored = null;
  let reads = 0;
  let writes = 0;
  const service = auth(t, {
    setItem: async (_key, value) => { writes++; await write.promise; stored = value; },
    getItem: () => { reads++; return reads <= 2 ? new Promise(() => {}) : Promise.resolve(stored); },
    removeItem: async () => assert.fail('terminal Unknown does not clean up'),
  });
  const email = 'late@example.com';
  service.requestOtp(email);
  let outcome;
  const verification = service.verifyOtp(email, '123456', async (attempt, onPersisted) => {
    outcome = await service.resolveMockSessionWrite(attempt, {
      isCurrent: () => true, publish: () => assert.fail('terminal attempt cannot publish'), onPersisted,
    });
    return outcome;
  });
  await flush();
  assert.equal(service.getOtpChallenge(email).saving, true);
  t.mock.timers.tick(3000);
  await flush();
  assert.equal(reads, 1);
  t.mock.timers.tick(2000);
  await flush();
  assert.equal(reads, 2);
  t.mock.timers.tick(1999);
  await flush();
  assert.equal(outcome, undefined);
  t.mock.timers.tick(1);
  await verification;
  assert.equal(outcome, 'unknown');
  assert.equal(writes, 1);
  assert.equal(service.getOtpChallenge(email).saving, true);
  write.resolve();
  await flush();
  assert.equal(service.getOtpChallenge(email).used, false);
  assert.equal(reads, 2);
  assert.equal((await service.readStoredSession()).user.email, email);
});

test('write rejection remains Unknown until the original storage record is confirmed', async (t) => {
  let stored;
  let reads = 0;
  let publishes = 0;
  const service = auth(t, {
    setItem: async (_key, value) => { stored = value; throw new Error('ack lost'); },
    getItem: async () => {
      if (++reads === 1) throw new Error('first confirmation unavailable');
      return stored;
    },
  });
  const result = await service.resolveMockSessionWrite(session, {
    isCurrent: () => true,
    publish: (value) => { assert.equal(value.user.id, session.user.id); publishes++; },
  });
  assert.equal(result, 'signed-in');
  assert.equal(reads, 2);
  assert.equal(publishes, 1);
});

test('a contradictory record stays Unknown even when the original acknowledgement later arrives', async (t) => {
  const write = Promise.withResolvers();
  let stored;
  let reads = 0;
  const service = auth(t, {
    setItem: (_key, value) => { stored = JSON.parse(value); return write.promise; },
    getItem: async () => {
      reads++;
      if (reads === 1) return JSON.stringify({ ...stored, session: { user: { id: 'mock:google', provider: 'google' } } });
      await write.promise;
      return JSON.stringify(stored);
    },
    removeItem: async () => assert.fail('terminal Unknown does not clean up'),
  });
  const result = service.resolveMockSessionWrite(session, {
    isCurrent: () => true, publish: () => assert.fail('contradiction is not success'),
  });
  t.mock.timers.tick(3000);
  await flush();
  assert.equal(reads, 2);
  write.resolve();
  assert.equal(await result, 'unknown');
});
