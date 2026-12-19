import { pagePath } from "./books";
import type { Catalog, Chart } from "./catalog";
import { h, icon } from "./dom";
import { isFavourite, library, markOpened, toggleFavourite } from "./library";

const PRELOAD = 2;

export function viewer(catalog: Catalog, chart: Chart, startPage: number, close: () => void, switchTo: (chart: Chart) => void) {
  const { book } = chart;
  let current = startPage;

  const slides = Array.from({ length: book.pages }, (_, i) =>
    h("div", { className: "slide" }, h("img", { alt: `Page ${i + 1}`, decoding: "async", draggable: false })),
  );
  const pager = h("div", { className: "pager" }, ...slides);

  const title = h("div", { className: "title" });
  const subtitle = h("div", { className: "subtitle" });
  const star = h("button", { className: "star", ariaLabel: "Favourite" });
  const back = h("button", { className: "back", ariaLabel: "Back" }, icon("back"));
  const others = chart.song.charts.filter((other) => other !== chart);
  const menu = h(
    "div",
    { className: "menu", hidden: true },
    ...others.map((other) => {
      const item = h("button", { textContent: other.book.name });
      item.onclick = () => switchTo(other);
      return item;
    }),
  );
  const switcher = others.length
    ? h("button", { className: "switch", ariaLabel: "Other books", onclick: () => (menu.hidden = !menu.hidden) }, icon("books"))
    : null;
  const bar = h(
    "header",
    { className: "bar" },
    back,
    h("div", { className: "heading" }, title, subtitle),
    h("div", { className: "actions" }, switcher, star),
    menu,
  );
  const root = h("div", { className: "viewer" }, pager, bar);

  const step = () => (matchMedia("(orientation: landscape) and (min-width: 768px)").matches ? 2 : 1);
  const slideWidth = () => slides[0].getBoundingClientRect().width;
  const zoomed = () => (visualViewport?.scale ?? 1) > 1.01;

  function load(page: number) {
    for (let p = page - PRELOAD; p <= page + PRELOAD + 1; p++) {
      const img = slides[p - 1]?.firstElementChild as HTMLImageElement | undefined;
      if (img && !img.src) img.src = pagePath(book, p);
    }
  }

  function show(page: number) {
    current = Math.min(Math.max(page, 1), book.pages);
    load(current);
    const visible = catalog.chartAt(book, current) ?? chart;
    title.textContent = visible.song.title;
    subtitle.textContent = `${book.name} · ${current} of ${book.pages}`;
    star.replaceChildren(icon(isFavourite(chart) ? "starred" : "star"));
    star.classList.toggle("on", isFavourite(chart));
  }

  function go(delta: number) {
    pager.scrollTo({ left: (current - 1 + delta * step()) * slideWidth(), behavior: "smooth" });
  }

  let settle = 0;
  pager.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      show(Math.round(pager.scrollLeft / slideWidth()) + 1);
      markOpened(chart, current);
    }, 120);
  });

  pager.addEventListener("click", (event) => {
    if (zoomed()) return;
    const x = event.clientX / window.innerWidth;
    if (x < 0.25) go(-1);
    else if (x > 0.75) go(1);
    else root.classList.toggle("chrome-hidden"), (menu.hidden = true);
  });

  const onKey = (event: KeyboardEvent) => {
    if (["ArrowRight", "PageDown", " "].includes(event.key)) event.preventDefault(), go(1);
    if (["ArrowLeft", "PageUp"].includes(event.key)) event.preventDefault(), go(-1);
    if (event.key === "Escape") close();
  };
  const onResize = () => pager.scrollTo({ left: (current - 1) * slideWidth() });

  back.onclick = close;
  star.onclick = () => toggleFavourite(chart);
  const unsubscribe = library.subscribe(() => show(current));

  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", onResize);
  markOpened(chart, current);
  show(current);
  requestAnimationFrame(onResize);

  return {
    element: root,
    destroy() {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      unsubscribe();
      root.remove();
    },
  };
}
