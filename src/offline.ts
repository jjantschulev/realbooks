import { BOOKS, pagePath } from "./books";
import type { Catalog } from "./catalog";
import { library } from "./library";

export const PAGES_CACHE = "pages-v1";
const SHELL_CACHE = "shell-v1";

export async function registerOffline() {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const assets = performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith("/assets/"))
    .map((url) => url.pathname);
  const shell = await caches.open(SHELL_CACHE);
  await shell.addAll(["/", ...assets]);
}

export async function saveFavourites(catalog: Catalog) {
  if (!("caches" in window)) return;
  const cache = await caches.open(PAGES_CACHE);
  const paths = library.get().favourites.flatMap(({ book: bookId, page }) => {
    const chart = catalog.chart(bookId, page);
    const book = BOOKS.find((b) => b.id === bookId);
    if (!chart || !book) return [];
    return Array.from({ length: chart.end - chart.page + 1 }, (_, i) => pagePath(book, chart.page + i));
  });
  for (const path of paths) {
    if (await cache.match(path)) continue;
    const response = await fetch(path);
    if (response.ok) await cache.put(path, response);
  }
}
