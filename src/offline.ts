import { pagePath } from "./books";
import type { Catalog, Song } from "./catalog";
import { chartPath, hasChart } from "./charts";
import { loadChartFonts, loadChartStage } from "./clean";
import { favouriteSongs, leadsWithChart } from "./library";

const CACHES = { pages: "pages-v2", shell: "shell-v2", data: "data-v1", sounds: "sounds-v2" };

export async function registerOffline() {
  if (!("serviceWorker" in navigator)) return;
  const [{ BAND_SCRIPT }] = await Promise.all([loadChartStage(), loadChartFonts(), navigator.serviceWorker.register("/sw.js")]);
  await navigator.serviceWorker.ready;
  const assets = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith("/assets/"))
    .map((url) => url.pathname);
  const shell = await caches.open(CACHES.shell);
  await shell.addAll([...new Set(["/", BAND_SCRIPT, ...assets])]);
}

const AT_ONCE = 6;
const TOP_KEPT = 300;

const pathOf = ({ url }: Request) => url.slice(location.origin.length);

async function keep(name: string, paths: string[]) {
  const cache = await caches.open(name);
  const kept = new Set((await cache.keys()).map(pathOf));
  const missing = [...new Set(paths)].filter((path) => !kept.has(path));
  for (let at = 0; at < missing.length; at += AT_ONCE) {
    await Promise.all(missing.slice(at, at + AT_ONCE).map(async (path) => {
      const response = await fetch(path);
      if (response.ok) await cache.put(path, response);
    }));
  }
}

async function keepOnly(name: string, paths: string[], allowed = paths) {
  const cache = await caches.open(name);
  const wanted = new Set(allowed);
  await Promise.all((await cache.keys()).filter((request) => !wanted.has(pathOf(request))).map((request) => cache.delete(request)));
  await keep(name, paths);
}

const pagesOf = (song: Song) => song.scans.flatMap(({ book, page, end }) => Array.from({ length: end - page + 1 }, (_, i) => pagePath(book, page + i)));

export async function keepOffline(catalog: Catalog) {
  if (!("caches" in window)) return;
  const songs = favouriteSongs(catalog);
  const charted = songs.filter(hasChart);
  await keep(CACHES.data, [chartPath(""), ...[...songs, ...catalog.songs.filter(({ rank, created }) => created || rank <= TOP_KEPT)].filter(hasChart).map(({ slug }) => chartPath(slug))]);
  await keepOnly(CACHES.pages, songs.filter((song) => !leadsWithChart(song)).flatMap(pagesOf));
  if (!charted.length) return;
  const { soundsOf, BAND_FILES, SOUNDS } = await loadChartStage();
  await keepOnly(CACHES.sounds, [...BAND_FILES, ...charted.flatMap(soundsOf)], [...BAND_FILES, ...SOUNDS]);
}

export const forgetOffline = () => ("caches" in window ? Promise.all([caches.delete(CACHES.data), caches.delete(CACHES.pages)]) : Promise.resolve());
