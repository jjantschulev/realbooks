import { pagePath, type Book } from "./books";
import type { Catalog, Scan } from "./catalog";
import { composerOf } from "./charts";
import { h, icon } from "./dom";
import { DISPLAY_MODES, scanDisplay, type DisplayMode } from "./settings";
import type { MakeStage } from "./stage";

const PRELOAD = 2;
const MODES: Record<DisplayMode, string> = { fit: "Fit Page", fill: "Fill Width", spread: "Two Pages" };

export const pager = (catalog: Catalog, scan: Scan, startPage: number): MakeStage => ({ refresh, moved }) => {
  const { book } = scan;
  let current = startPage;
  const slides = Array.from({ length: book.pages }, (_, i) => slide(book, i + 1));
  const element = h("div", { className: "pager" }, ...slides.map((each) => each.element));

  const mode = () => scanDisplay.get().mode;
  const slideWidth = () => slides[0].element.getBoundingClientRect().width;
  const clamp = (page: number) => Math.min(Math.max(page, 1), book.pages);
  const jump = (page: number, behavior: ScrollBehavior = "smooth") => element.scrollTo({ left: (clamp(page) - 1) * slideWidth(), behavior });

  function show(page: number) {
    current = clamp(page);
    element.dataset.mode = mode();
    element.dataset.parity = current % 2 ? "odd" : "even";
    for (let p = current - PRELOAD; p <= current + PRELOAD + 1; p++) slides[p - 1]?.load();
    refresh();
  }

  function turn(direction: 1 | -1) {
    const target = clamp(current + direction * (mode() === "spread" ? 2 : 1));
    slides[target - 1].element.scrollTop = 0;
    jump(target);
  }

  function advance(direction: 1 | -1): true {
    const { element: page } = slides[current - 1];
    const room = direction > 0 ? page.scrollHeight - page.clientHeight - page.scrollTop : page.scrollTop;
    if (mode() === "fill" && room > 4) page.scrollBy({ top: direction * page.clientHeight * 0.85, behavior: "smooth" });
    else turn(direction);
    return true;
  }

  let settle = 0;
  element.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      show(Math.round(element.scrollLeft / slideWidth()) + 1);
      moved({ chart: false, scan, page: current });
    }, 120);
  });

  const keepPage = new ResizeObserver(() => jump(current, "instant"));
  keepPage.observe(element);
  const unsubscribe = scanDisplay.subscribe(() => {
    show(current);
    requestAnimationFrame(() => jump(current, "instant"));
  });
  show(current);

  return {
    element,
    heading() {
      const { song } = catalog.scanAt(book, current) ?? scan;
      return { title: song.title, subtitle: composerOf(song) ?? `${book.name} · ${current} of ${book.pages}` };
    },
    display: () => ({
      icon: mode(),
      items: DISPLAY_MODES.map((option) => ({ label: MODES[option], leading: icon(option), checked: option === mode(), select: () => scanDisplay.set({ mode: option }) })),
    }),
    advance,
    destroy() {
      clearTimeout(settle);
      keepPage.disconnect();
      unsubscribe();
    },
  };
};

function slide(book: Book, page: number) {
  const { element, load } = scanImage(book, page);
  return { element: h("div", { className: "slide" }, element), load };
}

export function scanImage(book: Book, page: number) {
  const src = pagePath(book, page);
  const img = h("img", { alt: `Page ${page}`, decoding: "async", draggable: false });
  const retry = h("button", { className: "retry", ariaLabel: "Try again" }, icon("retry"));
  const element = h("div", { className: "sheet" }, h("div", { className: "spinner" }), img, retry);
  img.onload = () => (element.className = "sheet loaded");
  img.onerror = () => (element.className = "sheet failed");
  retry.onclick = () => {
    element.className = "sheet";
    img.removeAttribute("src");
    requestAnimationFrame(() => (img.src = src));
  };
  return {
    element,
    load() {
      if (!img.getAttribute("src")) img.src = src;
    },
  };
}
