import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/services/mock-purchase.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});

function setup(acknowledge) {
  const values = new Map();
  const storage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      const persist = () => { values.set(key, value); };
      if (acknowledge) await acknowledge(persist);
      else persist();
    },
  };
  const exports = {};
  runInNewContext(outputText, { exports, require: () => storage });
  return { ...exports, values };
}

const first = {
  id: 'first', name: '採購清單', createdAt: '2026-12-21T00:00:00Z',
  items: [{ id: 'salt', name: '鹽', amount: 2, unit: 'g', checked: false }],
  products: [{ id: 'soup', name: '湯', amount: 3, unit: '份' }],
};

test('purchase lists are isolated by account and repeated create preserves the stored list', async () => {
  const service = setup();
  await service.savePurchaseList('a', first);
  const updated = await service.updatePurchaseList('a', first.id, { name: '實驗菜單' });
  assert.equal(updated.name, '實驗菜單');
  const replay = await service.savePurchaseList('a', first);
  assert.equal(replay.name, '實驗菜單');
  assert.equal((await service.listPurchaseLists('a')).length, 1);
  assert.equal((await service.listPurchaseLists('b')).length, 0);
  assert.equal(await service.updatePurchaseList('b', first.id, { name: '別人的清單' }), null);
});

test('concurrent rename and item check both persist, without changing quantities or history order', async () => {
  const service = setup();
  await service.savePurchaseList('a', first);
  await service.savePurchaseList('a', { ...first, id: 'newer', createdAt: '2026-12-22T00:00:00Z' });
  await Promise.all([
    service.updatePurchaseList('a', first.id, { name: '已改名' }),
    service.updatePurchaseList('a', first.id, { itemId: 'salt', checked: true }),
  ]);
  const [newer, updated] = await service.listPurchaseLists('a');
  assert.equal(newer.id, 'newer');
  assert.equal(updated.id, 'first');
  assert.equal(updated.name, '已改名');
  assert.equal(updated.items[0].checked, true);
  assert.equal(updated.items[0].amount, 2);
  assert.equal(updated.products[0].amount, 3);
  assert.equal(await service.updatePurchaseList('a', first.id, { itemId: 'missing', checked: true }), null);
});

test('a lost write acknowledgement only succeeds with matching stored data, without resending', async () => {
  let writes = 0;
  const storageFailure = new Error('No acknowledgement');
  const accepted = setup((persist) => { writes++; persist(); throw storageFailure; });
  const saved = await accepted.savePurchaseList('a', first);
  assert.equal(saved.id, first.id);
  assert.equal(writes, 1);
  const uncertain = setup(() => { writes++; throw storageFailure; });
  await assert.rejects(uncertain.savePurchaseList('a', first), uncertain.PurchaseWriteUnknownError);
  assert.equal(writes, 2);
});

test('one selected recipe scales from the original yield and ambiguous duplicates cannot generate', () => {
  const source = readFileSync(new URL('../src/utils/purchase-draft.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: () => ({
    parseRecipeQuantity: (amount) => Number(amount) > 0 ? Number(amount) : null,
  }) });
  const recipe = {
    id: 'bread', name: '麵包', deletedAt: null, originalQuantity: 2, latestQuantity: 3, unit: '份',
    ingredients: [{ id: 'flour', name: '麵粉', quantity: 120, unit: 'g' }],
  };
  const at = new Date(2026, 11, 21);
  const list = exports.buildSingleProductPurchase(recipe, 6, 'id', at);
  assert.equal(list.name, '採購清單-2026/12/21');
  assert.equal(list.items[0].amount, 360);
  assert.equal(list.products[0].amount, 6);
  assert.equal(exports.buildSingleProductPurchase({
    ...recipe, ingredients: [...recipe.ingredients, { id: 'second', name: ' 麵粉 ', quantity: 5, unit: 'g' }],
  }, 6, 'id', at), null);
});
