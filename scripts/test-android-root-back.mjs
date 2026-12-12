import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/hooks/use-android-root-back.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});

function screen(platform = 'android') {
  let focused = true;
  let routeIndex = 0;
  let now = 0;
  let blocked = false;
  let keyboardVisible = false;
  let exits = 0;
  let keyboardDismissals = 0;
  let startFocus;
  let removeFocus;
  const notices = [];
  const listeners = new Map();
  const navigation = { isFocused: () => focused, getState: () => ({ index: routeIndex }) };

  function observe(name, callback) {
    assert.equal(listeners.has(name), false);
    listeners.set(name, callback);
    return { remove: () => listeners.delete(name) };
  }

  const imports = {
    'expo-router': {
      useNavigation: () => navigation,
      useFocusEffect: (effect) => { startFocus = effect; },
    },
    react: {
      useCallback: (callback) => callback,
      useLayoutEffect: (effect) => effect(),
      useRef: (current) => ({ current }),
    },
    'react-native': {
      AppState: { addEventListener: observe },
      BackHandler: { addEventListener: observe, exitApp: () => { exits++; } },
      Keyboard: {
        addListener: observe,
        isVisible: () => keyboardVisible,
        dismiss: () => { keyboardDismissals++; keyboardVisible = false; },
      },
      Platform: { OS: platform },
      ToastAndroid: { show: (...args) => { notices.push(args); }, SHORT: 0 },
    },
  };
  const exports = {};
  runInNewContext(outputText, { exports, performance: { now: () => now }, require: (name) => imports[name] });
  exports.useAndroidRootBack(() => blocked);
  removeFocus = startFocus();
  return {
    back: () => listeners.get('hardwareBackPress')?.() ?? false,
    time: (ms) => { now = ms; },
    block: (value) => { blocked = value; },
    setRoute: (index) => { routeIndex = index; },
    blur: () => { focused = false; removeFocus?.(); },
    focus: () => { focused = true; removeFocus = startFocus(); },
    changeAppState: (value) => listeners.get('change')?.(value),
    showKeyboard: () => { keyboardVisible = true; listeners.get('keyboardDidShow')?.(); },
    notices,
    exits: () => exits,
    keyboardDismissals: () => keyboardDismissals,
    subscriptions: () => listeners.size,
  };
}

test('first press displays the approved toast, and the second within the window exits once', () => {
  const root = screen();
  assert.equal(root.back(), true);
  assert.deepEqual(root.notices, [['再點一次返回就離開 App', 0]]);
  assert.equal(root.exits(), 0);
  root.time(1999);
  assert.equal(root.back(), true);
  assert.equal(root.exits(), 1);
  assert.equal(root.back(), true);
  assert.equal(root.notices.length, 2);
});

test('expired window, backgrounding, and focus loss clear the first press', () => {
  const root = screen();
  root.back();
  root.time(2000);
  root.back();
  root.changeAppState('background');
  root.changeAppState('active');
  root.back();
  root.blur();
  assert.equal(root.subscriptions(), 0);
  assert.equal(root.back(), false);
  root.focus();
  root.back();
  assert.equal(root.exits(), 0);
  assert.equal(root.notices.length, 4);
});

test('guard and keyboard take priority and disarm a prior press', () => {
  const root = screen();
  root.back();
  root.block(true);
  assert.equal(root.back(), true);
  assert.equal(root.exits(), 0);
  assert.equal(root.notices.length, 1);
  root.block(false);
  root.back();
  root.showKeyboard();
  assert.equal(root.back(), true);
  assert.equal(root.keyboardDismissals(), 1);
  root.back();
  assert.equal(root.exits(), 0);
  assert.equal(root.notices.length, 3);
});

test('nested and non-Android routes leave back to the platform', () => {
  const root = screen();
  root.setRoute(1);
  assert.equal(root.back(), false);
  assert.deepEqual(root.notices, []);
  for (const platform of ['ios', 'web']) {
    const other = screen(platform);
    assert.equal(other.subscriptions(), 0);
    assert.equal(other.back(), false);
  }
});
