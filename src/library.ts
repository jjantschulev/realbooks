import type { Catalog, Scan, Song } from "./catalog";
import { hasChart } from "./charts";
import { savedFolder } from "./saved";
import { isRecord } from "./schema";

export const CHART = "chart";

export type Place = { book: string; page: number; opened: number; variation?: string; overChart?: boolean };
export type Opened = { chart: true; variation?: string } | { chart: false; scan: Scan; page: number };

const RECENT_LIMIT = 30;

export const favourites = savedFolder("favourites", (value) => (typeof value === "number" ? value : undefined));
export const places = savedFolder("places", (value) =>
  isRecord(value) && typeof value.book === "string" && Number.isInteger(value.page) && typeof value.opened === "number" ? (value as Place) : undefined);

const songsOf = (catalog: Catalog, slugs: string[]) => slugs.flatMap((slug) => catalog.song(slug) ?? []);

export const isFavourite = (song: Song) => favourites.get(song.slug) !== undefined;
export const toggleFavourite = (song: Song) => favourites.set(song.slug, isFavourite(song) ? null : Date.now());
export const favouriteSongs = (catalog: Catalog) => songsOf(catalog, favourites.all().sort(([, a], [, b]) => a - b).map(([slug]) => slug));

export const recentSongs = (catalog: Catalog) =>
  songsOf(catalog, places.all().sort(([, a], [, b]) => b.opened - a.opened).slice(0, RECENT_LIMIT).map(([slug]) => slug)).filter((song) => !isFavourite(song));

export function remember(song: Song, opened: Opened) {
  places.set(song.slug, {
    ...(opened.chart ? { book: CHART, page: 1, ...(opened.variation && { variation: opened.variation }) } : { book: opened.scan.book.id, page: opened.page, ...(hasChart(song) && { overChart: true }) }),
    opened: Date.now(),
  });
}

export function placeOf(song: Song): Opened {
  const place = places.get(song.slug);
  const scan = song.scans.find((candidate) => candidate.book.id === place?.book);
  if (hasChart(song) && !(scan && place?.overChart)) return { chart: true, variation: place?.variation };
  return scan && place ? { chart: false, scan, page: place.page } : { chart: false, scan: song.scans[0], page: song.scans[0].page };
}
