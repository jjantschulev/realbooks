import type { Song } from "./catalog";
import type { Chart } from "./music/chart";
import type { Changes, SharedVariation, Variation } from "./music/variation";
import { isRecord, when } from "./schema";
import { createStore } from "./storage";

export type SongChart = { chart: Chart; variations: SharedVariation[]; lyrics: string };

const charted = createStore("charts", 2, when((value): value is Record<string, string> => isRecord(value), {}));

export const onCharted = charted.subscribe;
export const chartedSlugs = () => Object.keys(charted.get());
export const composerOf = (song: Song): string | undefined => charted.get()[song.slug];
export const hasChart = (song: Song) => composerOf(song) !== undefined;

export const chartPath = (path: string) => `/api/charts${path && `/${path}`}`;

async function request(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(chartPath(path), options);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

export async function refreshCharted() {
  const { songs } = (await (await request("")).json()) as { songs: Record<string, string> };
  if (JSON.stringify(songs) !== JSON.stringify(charted.get())) charted.set(songs);
}

export const chartsReady = () => (chartedSlugs().length ? Promise.resolve() : refreshCharted().catch(() => undefined));

export const loadChart = async (slug: string) => (await (await request(slug)).json()) as SongChart;

let written: Promise<unknown> = Promise.resolve();

function write(slug: string, path: string, options: RequestInit): Promise<unknown> {
  const result = written.then(() => request(`${slug}/${path}`, { ...options, keepalive: true }));
  written = result.then(() => loadChart(slug)).catch(() => undefined);
  return result;
}

export const saveVariation = (slug: string, { id, name, chords }: Variation) =>
  write(slug, `variations/${id}`, { method: "PUT", body: JSON.stringify({ name, chords }), headers: { "content-type": "application/json" } });

export const removeVariation = (slug: string, id: string) => write(slug, `variations/${id}`, { method: "DELETE" });

export const saveChords = (slug: string, chords: Changes) => write(slug, "chords", { method: "PUT", body: JSON.stringify(chords), headers: { "content-type": "application/json" } });

export const saveLyrics = (slug: string, text: string) => write(slug, "lyrics", { method: "PUT", body: text, headers: { "content-type": "text/plain" } });
