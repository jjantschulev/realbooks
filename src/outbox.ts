import { account } from "./account";
import { isUnborn } from "./drafts";
import { isRecord } from "./schema";
import { createSender } from "./sender";
import { createStore } from "./storage";
import { toast } from "./toast";

export type Change = { song: string; part: string; body: string | null; by: string };

const KEEPALIVE_LIMIT = 60_000;
const REFUSED = [400, 403, 404, 413];

const isChange = (value: unknown): value is Change =>
  isRecord(value) && [value.song, value.part, value.by].every((each) => typeof each === "string") && (value.body === null || typeof value.body === "string");
const store = createStore<Record<string, Change>>("outbox", 1, (value) => (isRecord(value) ? (Object.fromEntries(Object.entries(value).filter(([, each]) => isChange(each))) as Record<string, Change>) : {}));
const listeners = new Set<(song: string) => void>();

const keyOf = ({ song, part }: Change) => `${song}/${part}`;
const mine = () => Object.values(store.get()).filter(({ by }) => by === account()?.email);

async function deliver(change: Change) {
  const { song, part, body } = change;
  const headers = { "content-type": part === "lyrics" ? "text/plain" : "application/json" };
  const response = await fetch(`/api/charts/${song}/${part}`, { ...(body === null ? { method: "DELETE" } : { method: "PUT", body, headers }), keepalive: (body ?? "").length < KEEPALIVE_LIMIT });
  if (REFUSED.includes(response.status)) toast("The server did not accept your change");
  else if (!response.ok) throw new Error(`${keyOf(change)} answered ${response.status}`);
  const { [keyOf(change)]: now, ...others } = store.get();
  if (now?.body === body) store.set(others);
  listeners.forEach((listener) => listener(song));
}

export const outbox = createSender(() => mine().find(({ song }) => !isUnborn(song)), deliver);

export function post(song: string, part: string, body: string | null) {
  const change = { song, part, body, by: account()!.email };
  store.update((all) => ({ ...all, [keyOf(change)]: change }));
  outbox.soon();
}

export const unsent = (song: string) => mine().filter((change) => change.song === song);
export const onDelivered = (listener: (song: string) => void) => void listeners.add(listener);
export const dropChanges = (song: string) => store.update((all) => Object.fromEntries(Object.entries(all).filter(([, change]) => change.song !== song)));
export const forgetChanges = () => store.set({});
