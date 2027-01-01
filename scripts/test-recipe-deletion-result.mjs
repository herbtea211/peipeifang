import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(path, dependencies = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, Promise, setTimeout, clearTimeout, require: (name) => dependencies[name] });
  return exports;
}

const deletedRecipe = {
  id: 'soup', userId: 'a', name: 'Soup', createdAt: '2026-12-21T00:00:00Z',
  deletedAt: '2026-12-22T00:00:00Z', deletionRevision: 1, originalQuantity: 1, latestQuantity: 2, unit: '份',
  ingredients: [{ id: 'salt', recipeId: 'soup', name: '鹽', quantity: 3, unit: 'g', sortOrder: 0 }],
};
const restore = { id: 'soup', key: 'restore', kind: 'restore', revision: 1 };
const flush = () => new Promise((resolve) => setImmediate(resolve));

function setup({ incomplete = false, acknowledgement } = {}) {
  const recipes = [deletedRecipe];
  if (incomplete) recipes.push({ id: 'legacy', userId: 'a', name: 'Legacy', createdAt: deletedRecipe.createdAt, deletedAt: null });
  let stored = JSON.stringify({
    recipes,
    completedDeletions: { deleted: { id: 'soup', kind: 'delete', revision: 0 } },
  });
  let reads = 0;
  let writes = 0;
  const storage = {
    getItem: async () => { reads++; return stored; },
    setItem: async (_key, value) => { writes++; stored = value; await acknowledgement; },
  };
  const units = load('../src/constants/recipe-units.ts');
  const validation = load('../src/utils/recipe-validation.ts', { '@/constants/recipe-units': units });
  const mockRecipes = load('../src/services/mock-recipes.ts', {
    '@react-native-async-storage/async-storage': storage,
    '@/utils/recipe-validation': validation,
  });
  const wait = load('../src/utils/api-wait.ts', { '@/constants/api': { API_TIMEOUT_MS: 5000 } });
  const observer = load('../src/services/recipe-deletion-result.ts', {
    '@/services/mock-recipes': mockRecipes, '@/utils/api-wait': wait,
  });
  return { ...observer, ...mockRecipes, reads: () => reads, writes: () => writes };
}

test('fresh foreground native Restore can reuse a complete acknowledged snapshot', async () => {
  const service = setup();
  const result = await service.observeRecipeDeletion('a', restore, () => true).initial;
  assert.equal(service.reads(), 1);
  assert.equal(service.writes(), 1);
  assert.equal(result.status, 'confirmed-success');
  const current = service.foregroundRestoreSnapshot(result, 'android', true);
  assert.equal(current.length, 1);
  assert.equal(current[0].latestQuantity, 2);
  assert.equal(current[0].deletionRevision, 2);
  assert.equal(current[0].ingredients[0].name, '鹽');
  assert.equal(service.foregroundRestoreSnapshot(result, 'android', false), undefined);
  assert.equal(service.foregroundRestoreSnapshot(result, 'web', true), undefined);

  const replay = await service.observeRecipeDeletion('a', restore, () => true).initial;
  assert.equal(replay.status, 'confirmed-success');
  assert.equal(service.foregroundRestoreSnapshot(replay, 'ios', true), undefined);
  assert.equal(service.writes(), 1);

  const deleted = await service.observeRecipeDeletion('a', { ...restore, kind: 'delete', key: 'again', revision: 2 }, () => true).initial;
  assert.equal(deleted.status, 'confirmed-success');
  assert.equal(deleted.completeSnapshot, undefined);
  assert.equal(service.foregroundRestoreSnapshot(deleted, 'ios', true), undefined);
});

test('invalid full data cannot turn an acknowledged write into Unknown', async () => {
  const service = setup({ incomplete: true });
  const result = await service.observeRecipeDeletion('a', restore, () => true).initial;
  assert.equal(result.status, 'confirmed-success');
  assert.equal(service.foregroundRestoreSnapshot(result, 'ios', true), undefined);
  assert.equal(service.writes(), 1);
});

test('late acknowledgement cannot publish the original transaction snapshot', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const acknowledgement = Promise.withResolvers();
  const service = setup({ acknowledgement: acknowledgement.promise });
  const observer = service.observeRecipeDeletion('a', restore, () => true);
  await flush();
  t.mock.timers.tick(5000);
  assert.equal((await observer.initial).status, 'unknown');
  acknowledgement.resolve();
  await flush();
  const result = await observer.confirm();
  assert.equal(result.status, 'confirmed-success');
  assert.equal(service.foregroundRestoreSnapshot(result, 'ios', true), undefined);
  assert.equal(service.writes(), 1);
});
