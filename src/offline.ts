import { pagePath } from "./books";
import type { Catalog, Song } from "./catalog";
import { chartPath, hasChart } from "./charts";
import { loadChartFonts, loadChartStage } from "./clean";
import { library } from "./library";

const CACHES = { pages: "pages-v2", shell: "shell-v2", data: "data-v1", sounds: "sounds-v1" };

export async function registerOffline() {
  if (!("serviceWorker" in navigator)) return;
  await Promise.all([navigator.serviceWorker.register("/sw.js"), loadChartStage(), loadChartFonts()]);
  await navigator.serviceWorker.ready;
  const assets = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith("/assets/"))
    .map((url) => url.pathname);
  const shell = await caches.open(CACHES.shell);
  await shell.addAll(["/", ...new Set(assets)]);
}

async function keep(name: string, paths: string[]) {
  const cache = await caches.open(name);
  await Promise.all(paths.map(async (path) => {
    if (await cache.match(path)) return;
    const response = await fetch(path);
    if (response.ok) await cache.put(path, response);
  }));
}

const pagesOf = (song: Song) => song.scans.flatMap(({ book, page, end }) => Array.from({ length: end - page + 1 }, (_, i) => pagePath(book, page + i)));

export async function saveFavourites(catalog: Catalog) {
  if (!("caches" in window)) return;
  const songs = library.get().favourites.flatMap((slug) => catalog.song(slug) ?? []);
  const charted = songs.filter(hasChart);
  await keep(CACHES.data, [chartPath(""), ...charted.map(({ slug }) => chartPath(slug))]);
  await keep(CACHES.pages, songs.flatMap(pagesOf));
  if (!charted.length) return;
  const { soundsOf } = await loadChartStage();
  await keep(CACHES.sounds, [...new Set(charted.flatMap(soundsOf))]);
}
