import type { CreatedSong, SongFile, SongList } from "./api";
import type { Song } from "./catalog";
import { STYLES } from "./styles";
import { draftOf, drafts, dropDraft, onSent, rememberVersion, settled, wasSent } from "./drafts";
import type { Chart } from "./music/chart";
import type { SharedVariation, Variation } from "./music/variation";
import { dropChanges, onDelivered, outbox, post, unsent, type Change } from "./outbox";
import { account } from "./account";
import { isCreatedId } from "./music/edit/song";
import { group, isRecord, when } from "./schema";
import { createStore } from "./storage";

const list = createStore("charts", 3, group<SongList>({
  songs: when((value): value is Record<string, string> => isRecord(value), {}),
  created: when((value): value is CreatedSong[] => Array.isArray(value) && value.every((each) => isRecord(each) && typeof each.song === "string" && isRecord(each.author)), []),
}));

const me = () => {
  const { name, picture } = account()!;
  return { name, picture };
};

const listed = (chart: Chart, known?: CreatedSong): CreatedSong => ({ author: me(), mine: true, ...known, song: chart.song, title: chart.title, composer: chart.composer, style: chart.feel });

const withSong = (created: CreatedSong[], chart: Chart) =>
  created.some(({ song }) => song === chart.song) ? created.map((each) => (each.song === chart.song ? listed(chart, each) : each)) : [listed(chart), ...created];

export function createdSongs(): CreatedSong[] {
  const { created } = list.get();
  const known = new Map(created.map((each) => [each.song, each]));
  const unsent = drafts().filter(({ chart, version }) => version === null && !known.has(chart.song)).map(({ chart }) => listed(chart));
  return [...unsent, ...created.map((each) => (draftOf(each.song) ? listed(draftOf(each.song)!.chart, each) : each))];
}

export function onCharted(listener: () => void) {
  const off = [list.subscribe(listener), onSent(listener)];
  return () => off.forEach((each) => each());
}

export const chartedSlugs = () => [...Object.keys(list.get().songs), ...list.get().created.map(({ song }) => song)];
export const composerOf = (song: Song): string | undefined => song.created?.composer ?? list.get().songs[song.slug];
export const hasChart = (song: Song) => composerOf(song) !== undefined;
export const styleNamed = (name: string) => STYLES.find((style) => style.name === name) ?? STYLES[1];

export const chartPath = (path: string) => `/api/charts${path && `/${path}`}`;

async function request(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(chartPath(path), options);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

export async function refreshCharted() {
  const { songs, created } = (await (await request("")).json()) as SongList;
  if (JSON.stringify({ songs, created }) !== JSON.stringify(list.get())) list.set({ songs, created });
}

export const chartsReady = () => (chartedSlugs().length ? Promise.resolve() : refreshCharted().catch(() => undefined));

const fetchSong = async (slug: string) => (await (await request(slug)).json()) as SongFile;

export async function loadChart(slug: string): Promise<SongFile> {
  const changes = unsent(slug);
  const draft = draftOf(slug);
  const alone = draft && ((): SongFile => ({ chart: draft.chart, version: draft.version, author: null, editor: me(), editable: true, lyrics: "", variations: [] }))();
  if (alone?.version === null) return withUnsent({ ...alone, author: me() }, changes);
  try {
    const file = await fetchSong(slug);
    rememberVersion(slug, file.version);
    return withUnsent(draft ? { ...file, chart: draft.chart } : file, changes);
  } catch (error) {
    if (alone) return alone;
    throw error;
  }
}

const CALM = 2000;
let refreshing = 0;
onSent((chart) => {
  void outbox.flush();
  const slug = chart.song;
  if (isCreatedId(slug)) list.update(({ songs, created }) => ({ songs, created: withSong(created, chart) }));
  clearTimeout(refreshing);
  refreshing = window.setTimeout(() => void Promise.all([refreshCharted(), fetchSong(slug)]).catch(() => undefined), CALM);
});

onDelivered((slug) => void fetchSong(slug).catch(() => undefined));

export const saveVariation = (slug: string, { id, name, chords }: Variation) => post(slug, `variations/${id}`, JSON.stringify({ name, chords }));
export const removeVariation = (slug: string, id: string) => post(slug, `variations/${id}`, null);
export const saveLyrics = (slug: string, text: string) => post(slug, "lyrics", text);

function withUnsent(file: SongFile, changes: Change[]): SongFile {
  return changes.reduce((now, { part, body }) => {
    if (part === "lyrics") return { ...now, lyrics: body ?? "" };
    const id = part.split("/")[1];
    if (body === null) return { ...now, variations: now.variations.filter((each) => each.id !== id) };
    const variation: SharedVariation = { id, ...(JSON.parse(body) as Omit<Variation, "id">), author: me(), mine: true };
    const isKnown = now.variations.some((each) => each.id === id);
    return { ...now, variations: isKnown ? now.variations.map((each) => (each.id === id ? variation : each)) : [...now.variations, variation] };
  }, file);
}

export async function removeSong(slug: string) {
  dropDraft(slug);
  dropChanges(slug);
  await settled();
  if (wasSent(slug) || list.get().created.some(({ song }) => song === slug)) await request(slug, { method: "DELETE" });
  list.update(({ songs, created }) => ({ songs, created: created.filter(({ song }) => song !== slug) }));
}
