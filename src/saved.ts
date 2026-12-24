import { group, isRecord, type Schema } from "./schema";
import type { Store } from "./storage";

const PREFIX = "realbooks.saved/";

export type Entry = { value: unknown; at: number; waiting: boolean };
export type Change = { name: string; value: string; at: number };

const entries = new Map<string, Entry>();
const listeners = new Set<(names: string[]) => void>();
const announce = (names: string[]) => names.length && listeners.forEach((listener) => listener(names));

function load(name: string) {
  try {
    const entry: unknown = JSON.parse(localStorage.getItem(PREFIX + name) ?? "null");
    if (isRecord(entry) && Number.isInteger(entry.at)) return void entries.set(name, { value: entry.value, at: entry.at as number, waiting: entry.waiting === true });
  } catch {
    localStorage.removeItem(PREFIX + name);
  }
  entries.delete(name);
}

function put(name: string, entry: Entry) {
  entries.set(name, entry);
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(entry));
  } catch (error) {
    window.dispatchEvent(new CustomEvent("storage-failed", { detail: error }));
  }
}

const keys = () => Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at)!).filter((key) => key.startsWith(PREFIX));
keys().forEach((key) => load(key.slice(PREFIX.length)));

window.addEventListener("storage", ({ key }) => {
  if (!key?.startsWith(PREFIX)) return;
  const name = key.slice(PREFIX.length);
  load(name);
  announce([name]);
});

export const saved = {
  read: (name: string) => entries.get(name)?.value,
  names: (folder: string) => [...entries.keys()].filter((name) => name.startsWith(`${folder}/`)),
  write(changes: Record<string, unknown>, at = Date.now()) {
    const changed = Object.entries(changes).filter(([name, value]) => JSON.stringify(entries.get(name)?.value) !== JSON.stringify(value));
    changed.forEach(([name, value]) => put(name, { value: value ?? null, at: Math.max(at, (entries.get(name)?.at ?? -1) + 1), waiting: true }));
    announce(changed.map(([name]) => name));
  },
  waiting: () => [...entries].filter(([, entry]) => entry.waiting),
  sent(name: string, entry: Entry) {
    if (entries.get(name) === entry) put(name, { ...entry, waiting: false });
  },
  receive(changes: Change[]) {
    const news = changes.filter(({ name }) => !entries.get(name)?.waiting);
    news.forEach(({ name, value, at }) => put(name, { value: JSON.parse(value), at, waiting: false }));
    announce(news.map(({ name }) => name));
  },
  clear() {
    const names = [...entries.keys()];
    entries.clear();
    keys().forEach((key) => localStorage.removeItem(key));
    announce(names);
  },
  subscribe(listener: (names: string[]) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

const watch = (folder: string, listener: () => void) => saved.subscribe((names) => names.some((name) => name.startsWith(`${folder}/`)) && listener());

export function savedGroup<T extends object>(folder: string, fields: { [Field in keyof T]: Schema<T[Field]> }): Store<T> {
  const read = group(fields);
  const get = () => read(Object.fromEntries(Object.keys(fields).map((field) => [field, saved.read(`${folder}/${field}`)])));
  const set = (value: T) => {
    const before = get();
    saved.write(Object.fromEntries(Object.entries(value).filter(([field, next]) => next !== before[field as keyof T]).map(([field, next]) => [`${folder}/${field}`, next])));
  };
  return { get, set, update: (change) => set(change(get())), subscribe: (listener) => watch(folder, () => listener(get())) };
}

export function savedFolder<T>(folder: string, read: Schema<T | undefined>) {
  const get = (key: string) => read(saved.read(`${folder}/${key}`));
  return {
    get,
    set: (key: string, value: T | null) => saved.write({ [`${folder}/${key}`]: value }),
    all: () => saved.names(folder).flatMap((name) => {
      const key = name.slice(folder.length + 1);
      const value = get(key);
      return value === undefined ? [] : [[key, value] as const];
    }),
    subscribe: (listener: () => void) => watch(folder, listener),
  };
}
