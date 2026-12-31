import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function loadModule(path, require) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require });
  return exports;
}

const { canEnterRecipeQuantity, isPurchaseQuantity, parseRecipeQuantity, validRecipeDraft } = loadModule(
  '../src/utils/recipe-validation.ts', () => ({ recipeUnits: [[{ id: '份' }, { id: 'g' }]] }),
);
const { formatQuantity, formatConvertedQuantity } = loadModule('../src/utils/recipe-conversion.ts');

test('input accepts one fractional digit without silently truncating pasted values', () => {
  for (const value of ['', '.', '12.', '0.1', '.1', '999999.9', '1000000']) {
    assert.equal(canEnterRecipeQuantity(value), true, value);
  }
  for (const value of ['0.01', '12.00', '999999.999', '-1', '1e2', '1..2']) {
    assert.equal(canEnterRecipeQuantity(value), false, value);
  }
  for (const value of ['', '0', '12.', '1000000']) {
    assert.equal(parseRecipeQuantity(value), null, value);
  }
  assert.equal(parseRecipeQuantity('999999.9'), 999999.9);
  assert.equal(parseRecipeQuantity('0.1'), 0.1);
});

test('existing recipe precision remains valid on name-only edits and reads', () => {
  const draft = {
    name: '改名配方', unit: '份', quantity: '2.125',
    ingredients: [{ id: 'ingredient', name: '糖', unit: 'g', quantity: '0.001' }],
  };
  assert.equal(validRecipeDraft(draft), true);
  assert.equal(parseRecipeQuantity(draft.quantity), 2.125);
  assert.equal(parseRecipeQuantity(draft.ingredients[0].quantity), 0.001);
  assert.equal(parseRecipeQuantity('999999.999'), 999999.999);
});

test('display removes trailing zeros and rounds only the final value', () => {
  assert.equal(formatQuantity(12.000), '12');
  assert.equal(formatQuantity(1.2345), '1.235');
  assert.equal(formatQuantity(0.0001), '<0.001');
  assert.equal(formatQuantity(0.0008), '0.001');
  assert.equal(formatConvertedQuantity(1.2345, 1, 1), '1.235');
  assert.equal(formatConvertedQuantity(0.0001, 1, 10), '0.001');
  assert.equal(formatConvertedQuantity(1.234, 2.125, 3.375), '1.96');
  assert.equal(formatConvertedQuantity(1, 16, 1), '0.063');
});

test('purchase wheel accepts only one-decimal values in the confirmed range', () => {
  for (const v of [0.1, 19, 999.9]) assert.equal(isPurchaseQuantity(v), true);
  for (const v of [0, 0.01, 1.11, 999.99, 1000, NaN]) assert.equal(isPurchaseQuantity(v), false);
});
