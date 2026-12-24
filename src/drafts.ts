import { account } from "./account";
import type { Chart } from "./music/chart";
import { isRecord } from "./schema";
import { createSender } from "./sender";
import { createStore } from "./storage";
import { toast } from "./toast";

type Draft = { chart: Chart; version: string | null; tried?: string; refused?: boolean; by: string };

const KEEPALIVE_LIMIT = 60_000;

const isDraft = (value: unknown): value is Draft => isRecord(value) && isRecord(value.chart) && Array.isArray(value.chart.bars) && typeof value.by === "string" && (value.version === null || typeof value.version === "string");
const store = createStore<Record<string, Draft>>("drafts", 1, (value) => (isRecord(value) ? (Object.fromEntries(Object.entries(value).filter(([, each]) => isDraft(each))) as Record<string, Draft>) : {}));

const versions = new Map<string, string | null>();
const listeners = new Set<(chart: Chart) => void>();

export const drafts = () => Object.values(store.get()).filter(({ by }) => by === account()?.email);
export const draftOf = (slug: string) => drafts().find(({ chart }) => chart.song === slug);
export const rememberVersion = (slug: string, version: string | null) => void versions.set(slug, version);
export function onSent(listener: (chart: Chart) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const change = (slug: string, next: Partial<Draft>) => store.update((all) => (all[slug] ? { ...all, [slug]: { ...all[slug], ...next } } : all));
export const dropDraft = (slug: string) => store.update(({ [slug]: _, ...others }) => others);

export function saveSong(chart: Chart) {
  const slug = chart.song;
  const { version = versions.get(slug) ?? null, tried } = store.get()[slug] ?? {};
  store.set({ ...store.get(), [slug]: { chart, version, tried, by: account()!.email } });
  sender.soon();
}

async function digest(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

async function send(slug: string, { chart, version, tried }: Draft): Promise<void> {
  const text = JSON.stringify(chart);
  change(slug, { tried: await digest(text) });
  const body = JSON.stringify({ chart, version });
  const response = await fetch(`/api/charts/${slug}`, { method: "PUT", body, headers: { "content-type": "application/json" }, keepalive: body.length < KEEPALIVE_LIMIT });
  if (response.ok) {
    const saved = (await response.json()) as { version: string };
    versions.set(slug, saved.version);
    const now = store.get()[slug];
    if (!now) return;
    if (JSON.stringify(now.chart) === text) dropDraft(slug);
    else change(slug, { version: saved.version });
    return listeners.forEach((listener) => listener(chart));
  }
  if (!store.get()[slug]) return;
  if (response.status === 409) {
    const other = (await response.json()) as { version: string | null };
    const isMine = other.version !== null && other.version === tried;
    if (isMine || confirm(`“${chart.title}” also changed on another device. Keep the version on this device?`)) {
      change(slug, { version: other.version });
      return send(slug, store.get()[slug]);
    }
    return replaced(slug);
  }
  if (response.status === 400) {
    console.error(await response.text());
    toast("The server did not accept your change");
    return change(slug, { refused: true });
  }
  if (response.status === 403) {
    toast("You cannot change this song");
    return replaced(slug);
  }
  throw new Error(`${slug} answered ${response.status}: ${await response.text()}`);
}

function replaced(slug: string) {
  dropDraft(slug);
  window.dispatchEvent(new CustomEvent("song-replaced", { detail: slug }));
}

const sender = createSender(() => drafts().find(({ refused }) => !refused), (draft) => send(draft.chart.song, draft));
export const { settled } = sender;

export const isUnborn = (slug: string) => draftOf(slug)?.version === null;
export const wasSent = (slug: string) => versions.get(slug) !== undefined && versions.get(slug) !== null;

export const forgetDrafts = () => store.set({});
