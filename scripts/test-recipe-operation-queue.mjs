import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/hooks/recipe-operation-queue.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const exports = {};
runInNewContext(outputText, { exports });
const { createRecipeOperationQueue } = exports;

test('recipe operations wait for the active write and the destination, then run FIFO', () => {
  const queue = createRecipeOperationQueue();
  let destinationReady = true;
  queue.setReady(() => destinationReady);
  const finishWrite = queue.acquire();
  assert.ok(finishWrite);
  const order = [];
  let finishDelete;
  queue.enqueue((finish) => {
    order.push('delete');
    finishDelete = finish;
  });
  queue.enqueue((finish) => {
    order.push('restore');
    finish();
  });

  destinationReady = false;
  finishWrite();
  assert.deepEqual(order, []);
  assert.equal(queue.acquire(), undefined);

  destinationReady = true;
  queue.setReady(() => destinationReady);
  assert.deepEqual(order, ['delete']);
  assert.equal(queue.acquire(), undefined);
  finishDelete();
  assert.deepEqual(order, ['delete', 'restore']);
});

test('a stale Session release cannot start an old intent or unlock the current write', () => {
  const queue = createRecipeOperationQueue();
  const order = [];
  queue.setReady(() => true);
  const finishOldWrite = queue.acquire();
  assert.ok(finishOldWrite);
  queue.enqueue(() => order.push('old restore'));

  queue.clear();
  queue.setReady(() => true);
  const finishNewWrite = queue.acquire();
  assert.ok(finishNewWrite);
  queue.enqueue((finish) => {
    order.push('new delete');
    finish();
  });
  finishOldWrite();
  assert.deepEqual(order, []);
  finishNewWrite();
  assert.deepEqual(order, ['new delete']);
});
