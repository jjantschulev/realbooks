import { pagePath, type Book } from "./books";
import type { Catalog, Chart } from "./catalog";
import { h, icon } from "./dom";
import { isFavourite, library, markOpened, toggleFavourite } from "./library";
import { DISPLAY_MODES, settings, type DisplayMode } from "./settings";

const PRELOAD = 2;
const MODE_LABELS: Record<DisplayMode, string> = { fit: "Fit Page", fill: "Fill Width", spread: "Two Pages" };

type Actions = { close: () => void; switchTo: (chart: Chart) => void; shuffle: () => void };

export function viewer(catalog: Catalog, chart: Chart, startPage: number, { close, switchTo, shuffle }: Actions) {
  const { book } = chart;
  let current = startPage;

  const slides = Array.from({ length: book.pages }, (_, i) => sheet(book, i + 1));
  const pager = h("div", { className: "pager" }, ...slides.map((slide) => slide.element));

  const title = h("div", { className: "title" });
  const subtitle = h("div", { className: "subtitle" });
  const star = h("button", { className: "star", ariaLabel: "Favourite" });
  const back = h("button", { className: "back", ariaLabel: "Back" }, icon("back"));
  const display = h("button", { className: "display", ariaLabel: "Display" });
  const random = h("button", { className: "random", ariaLabel: "Random song", onclick: shuffle }, icon("shuffle"));

  const others = chart.song.charts.filter((other) => other !== chart);
  const booksMenu = menu(others.map((other) => ({ label: other.book.name, select: () => switchTo(other) })));
  const displayMenu = menu([]);
  const menus = [booksMenu, displayMenu];
  const toggle = (target: HTMLElement) => menus.forEach((m) => (m.hidden = m === target ? !m.hidden : true));
  const closeMenus = () => menus.forEach((m) => (m.hidden = true));
  const switcher = others.length ? h("button", { className: "switch", ariaLabel: "Other books", onclick: () => toggle(booksMenu) }, icon("books")) : null;
  display.onclick = () => toggle(displayMenu);

  const bar = h(
    "header",
    { className: "bar" },
    back,
    h("div", { className: "heading" }, title, subtitle),
    h("div", { className: "actions" }, random, switcher, display, star),
    booksMenu,
    displayMenu,
  );
  const root = h("div", { className: "viewer" }, bar, pager);
  root.addEventListener("animationend", (event) => event.target === root && root.classList.remove("entering"));

  const mode = () => settings.get().mode;
  const step = () => (mode() === "spread" ? 2 : 1);
  const slideWidth = () => slides[0].element.getBoundingClientRect().width;
  const zoomed = () => (visualViewport?.scale ?? 1) > 1.01;
  const clamp = (page: number) => Math.min(Math.max(page, 1), book.pages);

  function renderDisplay() {
    root.dataset.mode = mode();
    display.replaceChildren(icon(mode()));
    displayMenu.replaceChildren(
      ...DISPLAY_MODES.map((option) =>
        menuItem({ label: MODE_LABELS[option], leading: icon(option), checked: option === mode(), select: () => settings.set({ mode: option }) }),
      ),
    );
  }

  function show(page: number) {
    current = clamp(page);
    root.dataset.parity = current % 2 ? "odd" : "even";
    for (let p = current - PRELOAD; p <= current + PRELOAD + 1; p++) slides[p - 1]?.load();
    const visible = catalog.chartAt(book, current) ?? chart;
    title.textContent = visible.song.title;
    subtitle.textContent = `${book.name} · ${current} of ${book.pages}`;
    star.replaceChildren(icon(isFavourite(chart.song) ? "starred" : "star"));
    star.classList.toggle("on", isFavourite(chart.song));
  }

  function jump(page: number, behavior: ScrollBehavior = "smooth") {
    pager.scrollTo({ left: (clamp(page) - 1) * slideWidth(), behavior });
  }

  function turn(direction: 1 | -1) {
    const target = clamp(current + direction * step());
    slides[target - 1].element.scrollTop = 0;
    jump(target);
  }

  function advance(direction: 1 | -1) {
    const slide = slides[current - 1].element;
    if (mode() === "fill") {
      const room = direction > 0 ? slide.scrollHeight - slide.clientHeight - slide.scrollTop : slide.scrollTop;
      if (room > 4) return slide.scrollBy({ top: direction * slide.clientHeight * 0.85, behavior: "smooth" });
    }
    turn(direction);
  }

  let settle = 0;
  pager.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      show(Math.round(pager.scrollLeft / slideWidth()) + 1);
      markOpened(chart, current);
    }, 120);
  });

  root.addEventListener(
    "click",
    (event) => {
      if (menus.every((m) => m.hidden) || (event.target as Element).closest(".menu, .switch, .display")) return;
      event.stopPropagation();
      closeMenus();
    },
    true,
  );

  pager.addEventListener("click", (event) => {
    if (zoomed() || (event.target as Element).closest("button")) return;
    const x = event.clientX / window.innerWidth;
    if (x < 0.25) advance(-1);
    else if (x > 0.75) advance(1);
    else root.classList.toggle("chrome-hidden");
  });

  const onKey = (event: KeyboardEvent) => {
    if (["ArrowRight", "PageDown", " "].includes(event.key)) event.preventDefault(), advance(1);
    if (["ArrowLeft", "PageUp"].includes(event.key)) event.preventDefault(), advance(-1);
    if (event.key === "Escape") close();
  };

  const keepPage = new ResizeObserver(() => jump(current, "instant"));
  back.onclick = close;
  star.onclick = () => toggleFavourite(chart.song);
  const unsubscribeLibrary = library.subscribe(() => show(current));
  const unsubscribeSettings = settings.subscribe(() => {
    renderDisplay();
    closeMenus();
    requestAnimationFrame(() => jump(current, "instant"));
  });

  window.addEventListener("keydown", onKey);
  keepPage.observe(pager);
  renderDisplay();
  markOpened(chart, current);
  show(current);

  return {
    element: root,
    destroy(animated: boolean) {
      window.removeEventListener("keydown", onKey);
      keepPage.disconnect();
      unsubscribeLibrary();
      unsubscribeSettings();
      if (!animated) return root.remove();
      root.classList.remove("entering");
      root.classList.add("leaving");
      root.addEventListener("animationend", (event) => event.target === root && root.remove());
    },
  };
}

function sheet(book: Book, page: number) {
  const src = pagePath(book, page);
  const img = h("img", { alt: `Page ${page}`, decoding: "async", draggable: false });
  const retry = h("button", { className: "retry", ariaLabel: "Try again" }, icon("retry"));
  const frame = h("div", { className: "sheet" }, h("div", { className: "spinner" }), img, retry);
  const element = h("div", { className: "slide" }, frame);

  img.onload = () => (frame.className = "sheet loaded");
  img.onerror = () => (frame.className = "sheet failed");
  retry.onclick = () => {
    frame.className = "sheet";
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

type MenuItem = { label: string; leading?: Element; checked?: boolean; select: () => void };

function menu(items: MenuItem[]) {
  return h("div", { className: "menu", hidden: true }, ...items.map(menuItem));
}

function menuItem({ label, leading, checked, select }: MenuItem) {
  return h("button", { onclick: select }, leading ?? null, h("span", {}, label), checked ? icon("check") : null);
}
