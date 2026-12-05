import { API_TIMEOUT_MS } from '@/constants/api';

export type ApiWait<T> =
  | { kind: 'fulfilled'; value: T }
  | { kind: 'rejected'; error: unknown }
  | { kind: 'timeout' };

export async function waitForApi<T>(operation: Promise<T>): Promise<ApiWait<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation.then<ApiWait<T>, ApiWait<T>>(
        (value) => ({ kind: 'fulfilled', value }),
        (error: unknown) => ({ kind: 'rejected', error }),
      ),
      new Promise<ApiWait<T>>((resolve) => {
        timer = setTimeout(() => resolve({ kind: 'timeout' }), API_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
