import type { Chart } from "./catalog";
import { createStore } from "./storage";

export type ChartRef = { book: string; page: number };
export type Recent = ChartRef & { lastPage: number };
type Library = { favourites: ChartRef[]; recent: Recent[] };

const RECENT_LIMIT = 30;

const isRef = (value: unknown): value is ChartRef =>
  typeof value === "object" && value !== null && typeof (value as ChartRef).book === "string" && Number.isInteger((value as ChartRef).page);

const isLibrary = (value: unknown): value is Library =>
  typeof value === "object" &&
  value !== null &&
  Array.isArray((value as Library).favourites) &&
  Array.isArray((value as Library).recent) &&
  (value as Library).favourites.every(isRef) &&
  (value as Library).recent.every((item) => isRef(item) && Number.isInteger(item.lastPage));

export const library = createStore<Library>("library", 1, { favourites: [], recent: [] }, isLibrary);

const same = (a: ChartRef) => (b: ChartRef) => a.book === b.book && a.page === b.page;
export const refOf = (chart: Chart): ChartRef => ({ book: chart.book.id, page: chart.page });

export const isFavourite = (chart: Chart) => library.get().favourites.some(same(refOf(chart)));

export function toggleFavourite(chart: Chart) {
  const ref = refOf(chart);
  library.update((state) => ({
    ...state,
    favourites: isFavourite(chart) ? state.favourites.filter((item) => !same(ref)(item)) : [...state.favourites, ref],
  }));
}

export function markOpened(chart: Chart, lastPage: number) {
  const ref = refOf(chart);
  library.update((state) => ({
    ...state,
    recent: [{ ...ref, lastPage }, ...state.recent.filter((item) => !same(ref)(item))].slice(0, RECENT_LIMIT),
  }));
}

export const lastPageOf = (chart: Chart) => library.get().recent.find(same(refOf(chart)))?.lastPage;
