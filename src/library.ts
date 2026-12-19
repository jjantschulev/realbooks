import type { Catalog, Chart, Song } from "./catalog";
import { createStore } from "./storage";

type Place = { book: string; page: number };
type Library = { favourites: string[]; recent: string[]; places: Record<string, Place> };

const RECENT_LIMIT = 30;

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isPlace = (value: unknown): value is Place =>
  typeof value === "object" && value !== null && typeof (value as Place).book === "string" && Number.isInteger((value as Place).page);

const isLibrary = (value: unknown): value is Library =>
  typeof value === "object" &&
  value !== null &&
  isStrings((value as Library).favourites) &&
  isStrings((value as Library).recent) &&
  typeof (value as Library).places === "object" &&
  (value as Library).places !== null &&
  Object.values((value as Library).places).every(isPlace);

export const library = createStore<Library>("library", 2, { favourites: [], recent: [], places: {} }, isLibrary);

export const isFavourite = (song: Song) => library.get().favourites.includes(song.slug);

export function toggleFavourite(song: Song) {
  library.update((state) => ({
    ...state,
    favourites: isFavourite(song) ? state.favourites.filter((slug) => slug !== song.slug) : [...state.favourites, song.slug],
  }));
}

export function markOpened(chart: Chart, page: number) {
  const { slug } = chart.song;
  library.update((state) => ({
    ...state,
    recent: [slug, ...state.recent.filter((item) => item !== slug)].slice(0, RECENT_LIMIT),
    places: { ...state.places, [slug]: { book: chart.book.id, page } },
  }));
}

export function placeOf(song: Song): { chart: Chart; page: number } {
  const place = library.get().places[song.slug];
  const chart = song.charts.find((candidate) => candidate.book.id === place?.book);
  return chart && place ? { chart, page: place.page } : { chart: song.charts[0], page: song.charts[0].page };
}

export function importFirstLibrary(catalog: Catalog) {
  const key = "realbooks.library.v1";
  try {
    const old = JSON.parse(localStorage.getItem(key) ?? "null") as { favourites?: Place[]; recent?: (Place & { lastPage: number })[] } | null;
    if (!old) return;
    const songOf = (place: Place) => catalog.chart(place.book, place.page)?.song.slug;
    library.update((state) => ({
      favourites: [...new Set([...state.favourites, ...(old.favourites ?? []).flatMap((place) => songOf(place) ?? [])])],
      recent: [...new Set([...state.recent, ...(old.recent ?? []).flatMap((place) => songOf(place) ?? [])])].slice(0, RECENT_LIMIT),
      places: Object.fromEntries([
        ...[...(old.recent ?? [])].reverse().flatMap((place) => {
          const slug = songOf(place);
          return slug ? [[slug, { book: place.book, page: place.lastPage }] as const] : [];
        }),
        ...Object.entries(state.places),
      ]),
    }));
    localStorage.removeItem(key);
  } catch {
    localStorage.removeItem(key);
  }
}
