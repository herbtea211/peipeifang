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
  runInNewContext(outputText, { exports, require: (name) => dependencies[name] });
  return exports;
}

test('create returns complete fresh data, preserves idempotency, and refuses a stale approved name', async () => {
  const records = new Map();
  const writes = [];
  const reads = [];
  const storage = {
    getItem: async (key) => { reads.push(key); return records.get(key) ?? null; },
    setItem: async (key, value) => { writes.push(key); records.set(key, value); },
  };
  const units = load('../src/constants/recipe-units.ts');
  const validation = load('../src/utils/recipe-validation.ts', { '@/constants/recipe-units': units });
  const service = load('../src/services/mock-recipes.ts', {
    '@/utils/recipe-validation': validation,
    '@react-native-async-storage/async-storage': storage,
  });
  const draft = {
    name: 'Soup', quantity: '2', unit: '份',
    ingredients: [{ id: 'ingredient', name: '鹽', quantity: '3', unit: 'g' }],
  };

  const fresh = await service.createRecipeWithResult('a', 'first', draft, 'Soup');
  assert.equal(fresh.replayed, false);
  assert.equal(fresh.recipe.originalQuantity, 2);
  assert.equal(fresh.recipe.ingredients[0].quantity, 3);
  assert.equal(writes.length, 1);
  assert.equal(reads.length, 1);

  await assert.rejects(service.createRecipeWithResult('a', 'second', draft, 'Soup'),
    (error) => error instanceof service.RecipeNameChangedError && error.suggestedName === 'Soup（1）');
  assert.equal(writes.length, 1);
  const renamed = await service.createRecipeWithResult('a', 'second', draft, 'Soup（1）');
  assert.equal(renamed.replayed, false);
  assert.equal(renamed.recipe.name, 'Soup（1）');

  const replay = await service.createRecipeWithResult('a', 'second', draft, 'Soup（1）');
  assert.equal(replay.replayed, true);
  assert.equal(replay.recipe.id, renamed.recipe.id);
  assert.equal(writes.length, 2);
  assert.equal((await service.listCompleteRecipes('b')).length, 0);
});
