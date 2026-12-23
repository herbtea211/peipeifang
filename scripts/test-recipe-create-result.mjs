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

test('Edit returns the stored recipe while replay and deletion return no current data', async () => {
  const records = new Map();
  let reads = 0;
  let writes = 0;
  const storage = {
    getItem: async (key) => { reads++; return records.get(key) ?? null; },
    setItem: async (key, value) => { writes++; records.set(key, value); },
  };
  const units = load('../src/constants/recipe-units.ts');
  const validation = load('../src/utils/recipe-validation.ts', { '@/constants/recipe-units': units });
  const service = load('../src/services/mock-recipes.ts', {
    '@/utils/recipe-validation': validation,
    '@react-native-async-storage/async-storage': storage,
  });
  const draft = {
    name: 'Soup', quantity: '2', unit: '份',
    ingredients: [
      { id: 'first', name: '鹽', quantity: '3', unit: 'g' },
      { id: 'second', name: '糖', quantity: '4', unit: 'g' },
    ],
  };
  const { recipe } = await service.createRecipeWithResult('a', 'recipe', draft, 'Soup');
  const [key] = records.keys();
  const snapshot = JSON.parse(records.get(key));
  snapshot.recipes[0].latestQuantity = 8;
  snapshot.recipes[0].quantityRevision = 3;
  records.set(key, JSON.stringify(snapshot));

  const changed = { ...draft, name: 'Stew', quantity: '5', ingredients: [...draft.ingredients].reverse() };
  const result = await service.updateRecipe('a', recipe.id, 'edit', changed, 'Stew');
  assert.equal(reads, 2, 'one read per write transaction');
  assert.equal(result.status, 'saved');
  assert.equal(result.recipe.id, recipe.id);
  assert.equal(result.recipe.createdAt, recipe.createdAt);
  assert.equal(result.recipe.latestQuantity, 8);
  assert.equal(result.recipe.quantityRevision, 3);
  assert.equal(JSON.stringify(result.recipe), JSON.stringify(JSON.parse(records.get(key)).recipes[0]));
  assert.equal(result.recipe.ingredients.map(({ id, sortOrder }) => `${id}:${sortOrder}`).join(','), 'second:0,first:1');

  const reset = await service.updateRecipe('a', recipe.id, 'unit', { ...changed, unit: '盒' }, 'Stew');
  assert.equal(reset.recipe.latestQuantity, 5);
  assert.equal(reset.recipe.quantityRevision, 4);
  assert.equal(writes, 3);

  const replay = await service.updateRecipe('a', recipe.id, 'edit', changed, 'Stew');
  assert.equal(replay.status, 'replayed');
  assert.equal('recipe' in replay, false);
  assert.equal(writes, 3);
  const deletedSnapshot = JSON.parse(records.get(key));
  deletedSnapshot.recipes[0].deletedAt = '2026-12-21T00:00:00Z';
  records.set(key, JSON.stringify(deletedSnapshot));
  const deleted = await service.updateRecipe('a', recipe.id, 'new-edit', changed, 'Stew');
  assert.equal(deleted.status, 'deleted');
  assert.equal(writes, 3);
});
