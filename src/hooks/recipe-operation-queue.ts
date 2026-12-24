type Operation = (finish: () => void) => void;
type Intent = { operation: Operation; canStart?: () => boolean };

export function createRecipeOperationQueue() {
  const waiting: Intent[] = [];
  let ready: (() => boolean) | undefined;
  let draining = false;
  let active: symbol | undefined;

  function acquire() {
    const token = Symbol();
    active = token;
    return () => {
      if (active !== token) return;
      active = undefined;
      drain();
    };
  }

  function start(operation: Operation) {
    const finish = acquire();
    try {
      operation(finish);
    } catch (error) {
      finish();
      throw error;
    }
  }

  function drain() {
    if (draining) return;
    draining = true;
    const errors: unknown[] = [];
    try {
      while (ready?.() && !active) {
        const intent = waiting[0];
        if (!intent || intent.canStart?.() === false) break;
        waiting.shift();
        try {
          start(intent.operation);
        } catch (error) {
          errors.push(error);
        }
      }
    } finally {
      draining = false;
    }
    if (errors.length) throw errors[0];
  }

  return {
    drain,
    isBusy: () => active !== undefined,
    enqueue(operation: Operation, canStart?: () => boolean) {
      waiting.push({ operation, canStart });
      drain();
    },
    tryStart(operation: Operation) {
      if (!ready?.() || active || waiting.length) return;
      waiting.push({ operation });
      drain();
    },
    acquire() {
      drain();
      if (!ready?.() || active) return;
      return acquire();
    },
    setReady(value?: () => boolean) {
      ready = value;
      drain();
    },
    clear() {
      ready = undefined;
      active = undefined;
      waiting.length = 0;
    },
  };
}
