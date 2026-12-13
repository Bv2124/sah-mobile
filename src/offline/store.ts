// A tiny observable value for React's useSyncExternalStore. Pure TypeScript.
export interface Store<T> {
  getSnapshot(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Which saved items are being shown instead of fresh ones. The key is the cache id (a service id, "list:upcoming", "meta"),
 * the value is when that copy was saved. An entry is removed as soon as fresh data arrives.
 */
export interface CacheMarks {
  set(key: string, savedAt: string): void;
  clear(key: string): void;
  store: Store<Readonly<Record<string, string>>>;
}

export function createCacheMarks(): CacheMarks {
  const store = createStore<Readonly<Record<string, string>>>({});
  return {
    store,
    set(key, savedAt) {
      const current = store.getSnapshot();
      if (current[key] === savedAt) return;
      store.set({ ...current, [key]: savedAt });
    },
    clear(key) {
      const current = store.getSnapshot();
      if (!(key in current)) return;
      const { [key]: _removed, ...rest } = current;
      store.set(rest);
    },
  };
}
