import { matches, search, type Catalog, type Song } from "./catalog";
import { h, icon } from "./dom";
import { isFavourite, library, toggleFavourite } from "./library";
import { STYLES, type Filter } from "./styles";

type Open = (song: Song) => void;

const FILTERS: { filter: Filter; name: string }[] = [...STYLES.map((style) => ({ filter: style, name: style.name })), { filter: "blues", name: "Blues" }];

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

  let filter: Filter | null = null;
  const clear = h("button", { className: "clear", ariaLabel: "Clear", hidden: true }, icon("clear"));
  const content = h("main", { className: "content" });
  const chips = FILTERS.map((option) =>
    h("button", {
      className: "chip",
      textContent: option.name,
      onclick: () => {
        filter = filter === option.filter ? null : option.filter;
        render();
        content.scrollTop = 0;
      },
    }),
  );

  const render = () => {
    const query = input.value.trim();
    clear.hidden = query === "";
    chips.forEach((chip, i) => chip.classList.toggle("on", FILTERS[i].filter === filter));
    content.replaceChildren(...(query || filter ? results(catalog, query, filter, open) : saved(catalog, open)));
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
  library.subscribe(render);
  render();

  return h(
    "div",
    { className: "home" },
    h(
      "header",
      {},
      h("h1", {}, "Real Books"),
      h("label", { className: "search" }, icon("search"), input, clear),
      h("nav", { className: "filters" }, ...chips),
    ),
    content,
  );
}

function results(catalog: Catalog, query: string, filter: Filter | null, open: Open) {
  const pool = filter ? catalog.songs.filter((song) => matches(song, filter)) : catalog.songs;
  const songs = search(pool, query);
  if (songs.length === 0) return [h("p", { className: "empty" }, "No songs found")];
  return [h("ul", { className: "list" }, ...songs.map((song) => songRow(song, open)))];
}

function saved(catalog: Catalog, open: Open) {
  const { favourites, recent } = library.get();
  const songsOf = (slugs: string[]) => slugs.flatMap((slug) => catalog.song(slug) ?? []);
  return [
    section("Favourites", songsOf(favourites), open),
    section("Recent", songsOf(recent.filter((slug) => !favourites.includes(slug))), open),
  ].filter((node): node is HTMLElement => node !== null);
}

function section(title: string, songs: Song[], open: Open) {
  if (songs.length === 0) return null;
  return h("section", {}, h("h2", {}, title), h("ul", { className: "list" }, ...songs.map((song) => songRow(song, open))));
}

function songRow(song: Song, open: Open) {
  const favourite = isFavourite(song);
  const star = h("button", { className: favourite ? "star on" : "star", ariaLabel: "Favourite" }, icon(favourite ? "starred" : "star"));
  star.onclick = (event) => {
    event.stopPropagation();
    toggleFavourite(song);
  };
  const kind = song.blues ? `${song.style.name} · Blues` : song.style.name;
  const row = h(
    "li",
    { className: "row" },
    h("div", { className: "text" }, h("div", { className: "title" }, song.title), h("div", { className: "subtitle" }, kind)),
    star,
  );
  row.onclick = () => open(song);
  return row;
}
