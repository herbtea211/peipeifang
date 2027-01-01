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

test('purchase scales each selected recipe independently and blocks overlapping ingredients', async () => {
  const source = readFileSync(new URL('../src/utils/purchase-draft.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: () => ({
    isPurchaseQuantity: (amount) => amount >= 0.1 && amount <= 999.9 && Number.isInteger(amount * 10),
    parseRecipeQuantity: (amount) => Number(amount) > 0 ? Number(amount) : null,
  }) });
  const recipe = {
    id: 'bread', name: '麵包', deletedAt: null, originalQuantity: 2, latestQuantity: 3, unit: '份',
    ingredients: [{ id: 'flour', name: '麵粉', quantity: 120, unit: 'g' }],
  };
  const at = new Date(2026, 11, 21);
  const list = exports.buildProductPurchase([{ recipe, amount: 6 }], 'id', at);
  assert.equal(list.name, '採購清單-2026/12/21');
  assert.equal(list.items[0].amount, 360);
  assert.equal(list.products[0].amount, 6);
  const soup = { ...recipe, id: 'soup', ingredients: [{ id: 'flour', name: '水', quantity: 200, unit: 'ml' }] };
  const selections = [{ recipe, amount: 6 }, { recipe: soup, amount: 4 }];
  const combined = exports.buildProductPurchase(selections, 'multi', at);
  assert.equal(combined.products[0].amount, 6);
  assert.equal(combined.products[1].amount, 4);
  assert.equal(combined.items[0].amount, 360);
  assert.equal(combined.items[1].amount, 400);
  assert.notEqual(combined.items[0].id, combined.items[1].id);
  const edited = exports.buildProductPurchase([{ recipe, amount: 8 }, selections[1]], 'multi', at);
  assert.equal(edited.items[0].amount, 480);
  assert.equal(edited.items[1].amount, 400);
  assert.equal(edited.products[1].amount, 4);
  const service = setup();
  await service.savePurchaseList('owner', edited);
  const [reopened] = await service.listPurchaseLists('owner');
  assert.deepEqual(Array.from(reopened.products, ({ amount }) => amount), [8, 4]);
  assert.deepEqual(Array.from(reopened.items, ({ amount }) => amount), [480, 400]);
  const fractionalRecipe = {
    ...recipe, id: 'fractional', originalQuantity: 3,
    ingredients: [{ id: 'sugar', name: '糖', quantity: 1.234, unit: 'g' }],
  };
  const fractional = exports.buildProductPurchase([{ recipe: fractionalRecipe, amount: 0.1 }], 'precise', at);
  await service.savePurchaseList('owner', fractional);
  const restored = (await service.listPurchaseLists('owner')).find(({ id }) => id === 'precise');
  assert.equal(restored.items[0].amount, 1.234 * 0.1 / 3);
  assert.equal(restored.products[0].amount, 0.1);
  assert.equal(exports.buildProductPurchase([{ recipe, amount: 0.01 }], 'bad', at), null);
  assert.equal(exports.buildProductPurchase([{ recipe, amount: 6 }, { recipe: { ...recipe, id: 'other' }, amount: 4 }], 'id', at), null);
  assert.equal(exports.buildProductPurchase([{ recipe: {
    ...recipe, ingredients: [...recipe.ingredients, { id: 'second', name: ' 麵粉 ', quantity: 5, unit: 'g' }],
  }, amount: 6 }], 'id', at), null);
});

test('delete and undo preserve order, contents, owner and unrelated lists across reads', async () => {
  const service = setup();
  const second = { ...first, id: 'second', name: '第二份' };
  await service.savePurchaseList('a', first);
  await service.savePurchaseList('a', second);
  await service.savePurchaseList('b', first);
  const ids = (lists) => Array.from(lists, ({ id }) => id);
  assert.deepEqual(ids(await service.deletePurchaseList('a', first.id, 'cycle-1')), ['second']);
  assert.deepEqual(ids(await service.listPurchaseLists('a')), ['second']);
  assert.deepEqual(ids(await service.listPurchaseLists('b')), ['first']);
  assert.equal(await service.updatePurchaseList('a', first.id, { name: '不可修改' }), null);
  await assert.rejects(service.restorePurchaseList('b', first.id, 'cycle-1'));
  const restored = await service.restorePurchaseList('a', first.id, 'cycle-1');
  assert.deepEqual(ids(restored), ['first', 'second']);
  assert.deepEqual(JSON.parse(JSON.stringify(restored[0])), first);
  assert.deepEqual(ids(await service.deletePurchaseList('a', first.id, 'cycle-1')), ['first', 'second']);
  await service.deletePurchaseList('a', first.id, 'cycle-2');
  assert.deepEqual(ids(await service.restorePurchaseList('a', first.id, 'cycle-1')), ['second']);
  assert.deepEqual(ids(await service.deletePurchaseList('a', second.id, 'cycle-3')), []);
  assert.deepEqual(ids(await service.listPurchaseLists('a')), []);
  const restarted = setup();
  for (const [key, value] of service.values) restarted.values.set(key, value);
  assert.deepEqual(ids(await restarted.listPurchaseLists('a')), []);
  assert.deepEqual(ids(await restarted.restorePurchaseList('a', first.id, 'cycle-2')), ['first']);
});

test('delete and restore reconcile lost ACK with receipts without replaying a write', async () => {
  let fault = 'none';
  let writes = 0;
  const service = setup((persist) => {
    writes++;
    if (fault !== 'before') persist();
    if (fault !== 'none') throw Error('Lost ACK');
  });
  await service.savePurchaseList('a', first);
  fault = 'before';
  await assert.rejects(service.deletePurchaseList('a', first.id, 'cycle'), service.PurchaseDeletionUnknownError);
  assert.equal(await service.confirmPurchaseDeletion('a', first.id, 'cycle', false), undefined);
  assert.equal((await service.listPurchaseLists('a')).length, 1);
  fault = 'after';
  assert.equal((await service.deletePurchaseList('a', first.id, 'cycle')).length, 0);
  assert.equal((await service.restorePurchaseList('a', first.id, 'cycle')).length, 1);
  assert.equal(writes, 4);
  assert.equal((await service.listPurchaseLists('a')).length, 1);
});
