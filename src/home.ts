import { search, type Catalog, type Chart, type Song } from "./catalog";
import { h, icon } from "./dom";
import { isFavourite, library, toggleFavourite, type ChartRef } from "./library";

type Open = (chart: Chart, page?: number) => void;

export function home(catalog: Catalog, open: Open) {
  const input = h("input", {
    type: "search",
    placeholder: `Search ${catalog.songs.length.toLocaleString()} songs`,
    autocomplete: "off",
    spellcheck: false,
    enterKeyHint: "search",
  });
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("aria-label", "Search");

  const clear = h("button", { className: "clear", ariaLabel: "Clear", hidden: true }, icon("clear"));
  const content = h("main", { className: "content" });

  const render = () => {
    const query = input.value.trim();
    clear.hidden = query === "";
    content.replaceChildren(...(query ? results(catalog, query, open) : saved(catalog, open)));
  };

  input.addEventListener("input", () => {
    render();
    content.scrollTop = 0;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") (content.querySelector(".row") as HTMLElement | null)?.click();
    if (event.key === "Escape") (input.value = ""), render();
  });
  clear.onclick = () => {
    input.value = "";
    render();
    input.focus();
  };
  library.subscribe(() => {
    if (!input.value.trim()) render();
  });
  render();

  return h(
    "div",
    { className: "home" },
    h("header", {}, h("h1", {}, "Real Books"), h("label", { className: "search" }, icon("search"), input, clear)),
    content,
  );
}

function results(catalog: Catalog, query: string, open: Open) {
  const songs = search(catalog, query);
  if (songs.length === 0) return [h("p", { className: "empty" }, "No songs found")];
  return [h("ul", { className: "list" }, ...songs.map((song) => resultRow(song, open)))];
}

function resultRow(song: Song, open: Open) {
  const chips = song.charts.map((chart) => {
    const chip = h("button", { className: "chip", textContent: chart.book.name });
    chip.onclick = (event) => {
      event.stopPropagation();
      open(chart);
    };
    return chip;
  });
  const row = h("li", { className: "row" }, h("div", { className: "title" }, song.title), h("div", { className: "chips" }, ...chips));
  row.onclick = () => open(song.charts[0]);
  return row;
}

function saved(catalog: Catalog, open: Open) {
  const { favourites, recent } = library.get();
  const resolve = (refs: (ChartRef & { lastPage?: number })[]) =>
    refs.flatMap((ref) => {
      const chart = catalog.chart(ref.book, ref.page);
      return chart ? [{ chart, page: ref.lastPage }] : [];
    });
  return [
    section("Favourites", resolve(favourites), open),
    section("Recent", resolve(recent), open),
  ].filter((node): node is HTMLElement => node !== null);
}

function section(title: string, items: { chart: Chart; page?: number }[], open: Open) {
  if (items.length === 0) return null;
  return h(
    "section",
    {},
    h("h2", {}, title),
    h("ul", { className: "list" }, ...items.map(({ chart, page }) => savedRow(chart, open, page))),
  );
}

function savedRow(chart: Chart, open: Open, page?: number) {
  const star = h("button", { className: "star", ariaLabel: "Favourite" }, icon(isFavourite(chart) ? "starred" : "star"));
  star.classList.toggle("on", isFavourite(chart));
  star.onclick = (event) => {
    event.stopPropagation();
    toggleFavourite(chart);
  };
  const row = h(
    "li",
    { className: "row" },
    h("div", { className: "text" }, h("div", { className: "title" }, chart.song.title), h("div", { className: "subtitle" }, chart.book.name)),
    star,
  );
  row.onclick = () => open(chart, page);
  return row;
}
