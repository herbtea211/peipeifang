import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PurchaseItem, PurchaseList, PurchaseProduct } from '@/types/purchase';

const writes = new Map<string, Promise<void>>();

export class PurchaseWriteUnknownError extends Error {
  constructor(readonly confirm: () => Promise<PurchaseList | undefined>, cause: unknown) {
    super('Purchase list storage result is unknown', { cause });
  }
}

function keyFor(userId: string) {
  if (!userId) throw new Error('Missing purchase list owner');
  return `peipeifang.purchase.v1.${encodeURIComponent(userId)}`;
}

function isProduct(value: unknown): value is PurchaseProduct {
  if (!value || typeof value !== 'object') return false;
  const product = value as Partial<PurchaseProduct>;
  return typeof product.id === 'string' && !!product.id &&
    typeof product.name === 'string' && !!product.name.trim() &&
    typeof product.amount === 'number' && Number.isFinite(product.amount) && product.amount > 0 &&
    typeof product.unit === 'string' && !!product.unit.trim();
}

function isItem(value: unknown): value is PurchaseItem {
  return isProduct(value) && 'checked' in value && typeof value.checked === 'boolean';
}

function isList(value: unknown): value is PurchaseList {
  if (!value || typeof value !== 'object') return false;
  const list = value as Partial<PurchaseList>;
  return typeof list.id === 'string' && !!list.id &&
    typeof list.name === 'string' && !!list.name.trim() &&
    typeof list.createdAt === 'string' && Number.isFinite(Date.parse(list.createdAt)) &&
    Array.isArray(list.items) && list.items.length > 0 && list.items.every(isItem) &&
    new Set(list.items.map(({ id }) => id)).size === list.items.length &&
    (list.products === undefined || (Array.isArray(list.products) && list.products.every(isProduct)));
}

async function readLists(key: string): Promise<PurchaseList[]> {
  const stored = await AsyncStorage.getItem(key);
  if (stored === null) return [];
  const lists: unknown = JSON.parse(stored);
  if (!Array.isArray(lists) || !lists.every(isList) ||
      new Set(lists.map(({ id }) => id)).size !== lists.length) {
    throw new Error('Invalid purchase lists');
  }
  return lists;
}

async function persistList(key: string, lists: PurchaseList[], expected: PurchaseList) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(lists));
    return expected;
  } catch (cause) {
    async function confirm() {
      const current = await readLists(key).catch(() => undefined);
      const saved = current?.find(({ id }) => id === expected.id);
      return saved && JSON.stringify(saved) === JSON.stringify(expected) ? saved : undefined;
    }
    const saved = await confirm();
    if (saved) return saved;
    throw new PurchaseWriteUnknownError(confirm, cause);
  }
}

function writeInOrder<T>(key: string, write: () => Promise<T>) {
  const result = (writes.get(key) ?? Promise.resolve()).then(write);
  const finished = result.then(() => undefined, () => undefined);
  writes.set(key, finished);
  void finished.then(() => {
    if (writes.get(key) === finished) writes.delete(key);
  });
  return result;
}

export async function listPurchaseLists(userId: string) {
  return (await readLists(keyFor(userId))).sort((left, right) =>
    Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

export function savePurchaseList(userId: string, list: PurchaseList) {
  if (!isList(list)) throw new Error('Invalid purchase list');
  const key = keyFor(userId);
  return writeInOrder(key, async () => {
    const lists = await readLists(key);
    const existing = lists.find(({ id }) => id === list.id);
    if (existing) return existing;
    return persistList(key, [...lists, list], list);
  });
}

export function updatePurchaseList(userId: string, id: string, change: { name: string } | {
  itemId: string;
  checked: boolean;
}) {
  const key = keyFor(userId);
  return writeInOrder(key, async () => {
    const lists = await readLists(key);
    const current = lists.find((list) => list.id === id);
    if (!current) return null;
    let updated: PurchaseList;
    if ('name' in change) {
      const name = change.name.trim();
      if (!name) throw new Error('Missing purchase list name');
      updated = { ...current, name };
    } else {
      if (!current.items.some(({ id: itemId }) => itemId === change.itemId)) return null;
      updated = {
        ...current,
        items: current.items.map((item) => item.id === change.itemId ? { ...item, checked: change.checked } : item),
      };
    }
    return persistList(key, lists.map((list) => list.id === id ? updated : list), updated);
  });
}
