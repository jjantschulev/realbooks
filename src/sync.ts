import { account, signedOut } from "./account";
import { saved, type Change } from "./saved";
import { group, when } from "./schema";
import { createStore } from "./storage";

const BATCH = 400;
const DELAY = 1000;
const RETRY = 30_000;

const cursor = createStore("sync", 1, group({
  owner: when((value): value is string => typeof value === "string", ""),
  revision: when((value): value is number => Number.isInteger(value), 0),
}));

const send = (batch: ReturnType<typeof saved.waiting>, keepalive = false) =>
  fetch("/api/sync", {
    method: "POST",
    keepalive,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ since: cursor.get().revision, changes: batch.map(([name, { value, at }]): Change => ({ name, value: JSON.stringify(value), at })) }),
  });

async function exchange() {
  do {
    const batch = saved.waiting().slice(0, BATCH);
    const response = await send(batch);
    if (response.status === 401) return signedOut();
    if (!response.ok) throw new Error(`The sync answered ${response.status}`);
    const { revision, changes } = (await response.json()) as { revision: number; changes: Change[] };
    batch.forEach(([name, entry]) => saved.sent(name, entry));
    saved.receive(changes);
    cursor.update((state) => ({ ...state, revision }));
  } while (saved.waiting().length);
}

let running: Promise<void> | undefined;
let timer = 0;

export function sync(): Promise<void> {
  clearTimeout(timer);
  return (running ??= exchange()
    .catch((error) => {
      console.warn("The sync waits for a connection", error);
      timer = window.setTimeout(sync, RETRY);
    })
    .finally(() => (running = undefined)));
}

export function startSync() {
  const { email } = account()!;
  const { owner } = cursor.get();
  if (owner && owner !== email) forget();
  if (owner !== email) cursor.set({ owner: email, revision: 0 });

  saved.subscribe(() => {
    if (!saved.waiting().length) return;
    clearTimeout(timer);
    timer = window.setTimeout(sync, DELAY);
  });
  window.addEventListener("online", () => void sync());
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void sync());
  window.addEventListener("pagehide", () => {
    const batch = saved.waiting().slice(0, BATCH);
    if (batch.length) void send(batch, true).catch(() => undefined);
  });
  return sync();
}

export function forget() {
  saved.clear();
  cursor.set({ owner: "", revision: 0 });
}
