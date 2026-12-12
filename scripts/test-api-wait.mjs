import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function loadSource(path, imports = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    Promise,
    setTimeout,
    clearTimeout,
    require: (name) => imports[name],
  });
  return exports;
}

function loadWait({ mock }) {
  mock.timers.enable({ apis: ['setTimeout'] });
  const constants = loadSource('../src/constants/api.ts');
  return loadSource('../src/utils/api-wait.ts', { '@/constants/api': constants }).waitForApi;
}

test('returns the original fulfillment value and rejection reason', async (t) => {
  const waitForApi = loadWait(t);
  const value = { id: 'recipe-1' };
  const error = new Error('storage rejected');
  const fulfilled = await waitForApi(Promise.resolve(value));
  const rejected = await waitForApi(Promise.reject(error));
  assert.equal(fulfilled.kind, 'fulfilled');
  assert.equal(fulfilled.value, value);
  assert.equal(rejected.kind, 'rejected');
  assert.equal(rejected.error, error);
});

test('defaults to 5 seconds and supports an independent custom deadline', async (t) => {
  const waitForApi = loadWait(t);
  const operation = Promise.withResolvers();
  let defaultResult;
  const defaultWait = waitForApi(operation.promise).then((result) => { defaultResult = result; });
  let customResult;
  const customWait = waitForApi(operation.promise, 2000).then((result) => { customResult = result; });

  t.mock.timers.tick(1999);
  await Promise.resolve();
  assert.equal(customResult, undefined);
  t.mock.timers.tick(1);
  await customWait;
  assert.equal(customResult.kind, 'timeout');
  t.mock.timers.tick(2999);
  await Promise.resolve();
  assert.equal(defaultResult, undefined);
  t.mock.timers.tick(1);
  await defaultWait;
  assert.equal(defaultResult.kind, 'timeout');

  operation.resolve('late fulfillment');
  assert.equal(await operation.promise, 'late fulfillment');
  assert.equal(defaultResult.kind, 'timeout');
  assert.equal(customResult.kind, 'timeout');
});

test('preserves a late rejection on the original Promise', async (t) => {
  const waitForApi = loadWait(t);
  const operation = Promise.withResolvers();
  const wait = waitForApi(operation.promise, 1);
  t.mock.timers.tick(1);
  assert.equal((await wait).kind, 'timeout');
  const error = new Error('late storage rejection');
  operation.reject(error);
  await assert.rejects(operation.promise, (reason) => reason === error);
});
