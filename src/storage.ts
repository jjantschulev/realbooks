import type { Schema } from "./schema";

export type Store<T> = {
  get(): T;
  set(value: T): void;
  update(change: (value: T) => T): void;
  subscribe(listener: (value: T) => void): () => void;
};

export function createStore<T>(name: string, version: number, schema: Schema<T>): Store<T> {
  const key = `realbooks.${name}.v${version}`;
  const listeners = new Set<(value: T) => void>();
  let value = read();

  function read(): T {
    try {
      return schema(JSON.parse(localStorage.getItem(key) ?? "null"));
    } catch {
      return schema(null);
    }
  }

  function set(next: T) {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (error) {
      window.dispatchEvent(new CustomEvent("storage-failed", { detail: error }));
    }
    listeners.forEach((listener) => listener(value));
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== key) return;
    value = read();
    listeners.forEach((listener) => listener(value));
  });

  return {
    get: () => value,
    set,
    update: (change) => set(change(value)),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const persistStorage = () => navigator.storage?.persist?.() ?? Promise.resolve(false);
