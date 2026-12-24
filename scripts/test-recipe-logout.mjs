import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/hooks/use-recipe-logout.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const tick = () => new Promise((resolve) => setImmediate(resolve));

function setup(platform) {
  const pending = Promise.withResolvers();
  const alerts = [];
  const toasts = [];
  const stateUpdates = [];
  let signOutCalls = 0;
  let disableGuardCalls = 0;
  let onUnlockedCalls = 0;
  let canStart = true;
  let beforePublish;
  const dependencies = {
    'expo-router': { usePreventRemove: () => () => { disableGuardCalls++; } },
    react: {
      useCallback: (f) => f,
      useEffect: () => {},
      useRef: (current) => ({ current }),
      useState: (value) => [value, (next) => { stateUpdates.push(next); }],
    },
    'react-native': { Platform: { OS: platform }, ToastAndroid: { show: (value) => toasts.push(value), SHORT: 0 } },
    '@/hooks/use-auth': { useAuth: () => ({
      signOut: (publish) => { signOutCalls++; beforePublish = publish; return pending.promise; },
    }) },
    '@/utils/alert': { showAlert: (title, _message, buttons) => alerts.push({ title, buttons }) },
  };
  const exports = {};
  runInNewContext(outputText, { exports, require: (name) => dependencies[name] });
  return {
    ...exports.useRecipeLogout(() => canStart, () => { onUnlockedCalls++; }),
    alerts, toasts, stateUpdates,
    signOutCalls: () => signOutCalls,
    unlocks: () => onUnlockedCalls,
    disabled: () => disableGuardCalls,
    setCanStart: (value) => { canStart = value; },
    finish: () => { beforePublish(); pending.resolve(); },
    fail: () => pending.reject(new Error('definitely failed')),
  };
}

test('native confirmation can cancel without changing the active session', () => {
  const logout = setup('android');
  logout.request();
  assert.equal(logout.alerts[0].title, '確定登出APP嗎？');
  assert.equal(logout.alerts[0].buttons[0].text, '取消登出');
  assert.equal(logout.alerts[0].buttons[1].text, '確定');
  assert.equal(logout.isLocked(), true);
  logout.alerts[0].buttons[0].onPress();
  assert.equal(logout.isLocked(), false);
  assert.equal(logout.signOutCalls(), 0);
});

test('native confirmation locks one attempt; authoritative success drops pending index data', async () => {
  const logout = setup('ios');
  logout.request();
  const [, confirmation] = logout.alerts[0].buttons;
  confirmation.onPress();
  confirmation.onPress();
  logout.alerts[0].buttons[0].onPress();
  logout.request();
  assert.equal(logout.signOutCalls(), 1);
  assert.equal(logout.isLocked(), true);
  logout.publishIndexRead(() => assert.fail('success drops deferred read'));
  assert.equal(logout.disabled(), 0);
  logout.finish();
  await tick();
  assert.equal(logout.disabled(), 1);
  assert.equal(logout.unlocks(), 0, 'successful redirect retains the lock until unmount');
});

test('a definite failure unlocks the screen and resumes the current pending read', async () => {
  const logout = setup('android');
  logout.request();
  logout.alerts[0].buttons[1].onPress();
  let published = 0;
  logout.publishIndexRead(() => { published++; });
  assert.equal(published, 0);
  logout.fail();
  await tick();
  assert.equal(logout.isLocked(), false);
  assert.equal(published, 1);
  assert.equal(logout.disabled(), 0);
  assert.deepEqual(logout.toasts, ['登出失敗，請稍後再試']);
});

test('Web opens no confirmation, and a newly blocked native route cannot sign out', () => {
  const web = setup('web');
  web.request();
  assert.equal(web.alerts.length, 0);
  const native = setup('android');
  native.request();
  native.setCanStart(false);
  native.alerts[0].buttons[1].onPress();
  assert.equal(native.signOutCalls(), 0);
  assert.equal(native.isLocked(), false);
});
