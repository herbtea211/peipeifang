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

type DeletionReceipt = { id: string; token: string; restored: boolean };
type PurchaseSnapshot = { lists: PurchaseList[]; deletions: DeletionReceipt[] };

export class PurchaseDeletionStaleError extends Error {}

export class PurchaseDeletionUnknownError extends Error {
  constructor(readonly confirm: () => Promise<PurchaseList[] | undefined>, cause: unknown) {
    super('Purchase deletion result is unknown', { cause });
  }
}

function isDeletionReceipt(value: unknown): value is DeletionReceipt {
  if (!value || typeof value !== 'object') return false;
  const receipt = value as Partial<DeletionReceipt>;
  return typeof receipt.id === 'string' && typeof receipt.token === 'string' &&
    !!receipt.token && typeof receipt.restored === 'boolean';
}

async function readSnapshot(key: string): Promise<PurchaseSnapshot> {
  const stored = await AsyncStorage.getItem(key);
  const parsed: unknown = stored === null ? [] : JSON.parse(stored);
  const snapshot = Array.isArray(parsed) ? { lists: parsed, deletions: [] } : parsed;
  if (!snapshot || typeof snapshot !== 'object') throw new Error('Invalid purchase snapshot');
  const { lists, deletions } = snapshot as Partial<PurchaseSnapshot>;
  if (!Array.isArray(lists) || !lists.every(isList) ||
      !Array.isArray(deletions) || !deletions.every(isDeletionReceipt)) {
    throw new Error('Invalid purchase snapshot');
  }
  const ids = new Set(lists.map(({ id }) => id));
  const deletedIds = deletions.filter(({ restored }) => !restored).map(({ id }) => id);
  if (ids.size !== lists.length || new Set(deletions.map(({ token }) => token)).size !== deletions.length ||
      new Set(deletedIds).size !== deletedIds.length || deletions.some(({ id }) => !ids.has(id))) {
    throw new Error('Invalid purchase snapshot');
  }
  return { lists, deletions };
}

function activeLists({ lists, deletions }: PurchaseSnapshot) {
  const deleted = new Set(deletions.filter(({ restored }) => !restored).map(({ id }) => id));
  return lists.filter(({ id }) => !deleted.has(id)).sort((left, right) =>
    Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

function writeSnapshot(key: string, snapshot: PurchaseSnapshot) {
  return AsyncStorage.setItem(key, JSON.stringify(snapshot.deletions.length ? snapshot : snapshot.lists));
}

async function persistList(key: string, snapshot: PurchaseSnapshot, expected: PurchaseList) {
  try {
    await writeSnapshot(key, snapshot);
    return expected;
  } catch (cause) {
    async function confirm() {
      const current = await readSnapshot(key).catch(() => undefined);
      const saved = current && activeLists(current).find(({ id }) => id === expected.id);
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
  return activeLists(await readSnapshot(keyFor(userId)));
}

export function savePurchaseList(userId: string, list: PurchaseList) {
  if (!isList(list)) throw new Error('Invalid purchase list');
  const key = keyFor(userId);
  return writeInOrder(key, async () => {
    const snapshot = await readSnapshot(key);
    const { lists } = snapshot;
    const existing = lists.find(({ id }) => id === list.id);
    if (existing) {
      if (!activeLists(snapshot).some(({ id }) => id === list.id)) throw new Error('Purchase list is deleted');
      return existing;
    }
    return persistList(key, { ...snapshot, lists: [...lists, list] }, list);
  });
}

export function updatePurchaseList(userId: string, id: string, change: { name: string } | {
  itemId: string;
  checked: boolean;
}) {
  const key = keyFor(userId);
  return writeInOrder(key, async () => {
    const snapshot = await readSnapshot(key);
    const { lists } = snapshot;
    const current = activeLists(snapshot).find((list) => list.id === id);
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
    return persistList(key, { ...snapshot, lists: lists.map((list) => list.id === id ? updated : list) }, updated);
  });
}

export async function confirmPurchaseDeletion(userId: string, id: string, token: string, restored: boolean) {
  const observed = await readSnapshot(keyFor(userId)).catch(() => undefined);
  if (!observed?.deletions.some((entry) =>
    entry.id === id && entry.token === token && (!restored || entry.restored))) return undefined;
  return activeLists(observed);
}

function changeDeletion(userId: string, id: string, token: string, restored: boolean) {
  if (!id || !token) throw new Error('Missing purchase deletion identity');
  const key = keyFor(userId);
  return writeInOrder(key, async () => {
    const snapshot = await readSnapshot(key);
    const matching = snapshot.deletions.find((entry) => entry.token === token);
    if (matching && matching.id !== id) throw new Error('Invalid purchase deletion identity');
    const current = snapshot.deletions.find((entry) => entry.id === id && !entry.restored);

    if (restored) {
      if (matching?.restored) return activeLists(snapshot);
      if (!current || current.token !== token) throw new PurchaseDeletionStaleError('Purchase deletion is no longer active');
    } else {
      if (matching) return activeLists(snapshot);
      if (current || !snapshot.lists.some((list) => list.id === id)) throw new PurchaseDeletionStaleError('Purchase list unavailable');
    }

    const receipt: DeletionReceipt = { id, token, restored };
    const deletions = restored
      ? snapshot.deletions.map((entry) => entry.token === token ? receipt : entry)
      : [...snapshot.deletions, receipt];
    const next = { ...snapshot, deletions };
    try {
      // Persist the deletion receipt with the list in its original slot for stable Undo.
      await writeSnapshot(key, next);
      return activeLists(next);
    } catch (cause) {
      const confirm = () => confirmPurchaseDeletion(userId, id, token, restored);
      const confirmed = await confirm();
      if (confirmed) return confirmed;
      throw new PurchaseDeletionUnknownError(confirm, cause);
    }
  });
}

export function deletePurchaseList(userId: string, id: string, token: string) {
  return changeDeletion(userId, id, token, false);
}

export function restorePurchaseList(userId: string, id: string, token: string) {
  return changeDeletion(userId, id, token, true);
}
