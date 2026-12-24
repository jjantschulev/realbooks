import { avatar } from "./avatar";
import type { Catalog, Song } from "./catalog";
import { search } from "./search";
import { hasChart, onCharted } from "./charts";
import { h, icon } from "./dom";
import { FILTERS, type Filter } from "./filters";
import { favourites, favouriteSongs, isFavourite, places, recentSongs, toggleFavourite } from "./library";
import { profile } from "./profile";
import { limitName, pickRandom, RANDOM_LIMITS, randomSettings } from "./random";

type Open = (song: Song) => void;

const NEWEST = 8;
const TOP_RANK = 100;

export function home(catalog: Catalog, { open, create }: { open: Open; create: () => void }) {
  const input = h("input", {
    type: "search",
    autocomplete: "off",
    spellcheck: false,
    enterKeyHint: "search",
  });
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("aria-label", "Search");

  const active = new Map<Filter["group"], Filter>();
  const clear = h("button", { className: "clear", ariaLabel: "Clear", hidden: true }, icon("clear"));
  const content = h("main", { className: "content" });
  const chips = FILTERS.map((filter) =>
    h("button", {
      className: "chip",
      textContent: filter.name,
      onclick: () => {
        if (active.get(filter.group) === filter) active.delete(filter.group);
        else active.set(filter.group, filter);
        render();
        content.scrollTop = 0;
      },
    }),
  );
  const shuffle = h("button", { className: "shuffle round", ariaLabel: "Random song" }, icon("shuffle"));
  const limit = h(
    "select",
    { className: "limit", ariaLabel: "Random from", onchange: () => randomSettings.set({ top: Number(limit.value) }) },
    ...RANDOM_LIMITS.map((top) => h("option", { value: String(top), textContent: limitName(top) })),
  );
  const showLimit = () => void (limit.value = String(randomSettings.get().top));
  randomSettings.subscribe(showLimit);
  showLimit();

  const browsing = () => input.value.trim() !== "" || active.size > 0;
  const visible = () =>
    search(
      catalog.songs.filter((song) => [...active.values()].every((filter) => filter.test(song))),
      input.value.trim(),
    );

  const render = () => {
    clear.hidden = input.value.trim() === "";
    input.placeholder = `Search ${catalog.songs.length.toLocaleString()} songs`;
    chips.forEach((chip, i) => chip.classList.toggle("on", active.get(FILTERS[i].group) === FILTERS[i]));
    content.replaceChildren(...(browsing() ? results(visible(), open) : saved(catalog, open)));
  };

  const random = (current?: Song) => pickRandom(visible(), current);
  shuffle.onclick = () => {
    const song = random();
    if (song) open(song);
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
  favourites.subscribe(render);
  places.subscribe(render);
  onCharted(render);
  render();

  const me = profile();
  const element = h(
    "div",
    { className: "home" },
    h(
      "header",
      {},
      h("div", { className: "title-row" }, h("h1", {}, "Real Books"), h("button", { className: "round", ariaLabel: "New song", onclick: create }, icon("plus")), me.button, me.panel),
      h("div", { className: "find" }, h("label", { className: "search" }, icon("search"), input, clear), h("div", { className: "randomizer" }, limit, shuffle)),
      h("nav", { className: "filters" }, ...chips),
    ),
    content,
  );
  me.guard(element);
  content.addEventListener("scroll", () => element.classList.toggle("scrolled", content.scrollTop > 0), { passive: true });
  return { element, random };
}

function results(songs: Song[], open: Open) {
  if (songs.length === 0) return [h("p", { className: "empty" }, "No songs found")];
  return [h("ul", { className: "list" }, ...songs.map((song) => songRow(song, open)))];
}

function saved(catalog: Catalog, open: Open) {
  const [liked, recent] = [favouriteSongs(catalog), recentSongs(catalog)];
  const ours = catalog.songs.filter((song) => song.created && !liked.includes(song) && !recent.includes(song)).slice(0, NEWEST);
  return [
    section("Favourites", liked, open),
    section("Recent", recent, open),
    section("Our Songs", ours, open),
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
  const { author } = song.created ?? {};
  const kind = [song.rank <= TOP_RANK && `#${song.rank}`, author && `by ${author.name}`, song.style.name, song.blues && "Blues"].filter(Boolean).join(" · ");
  const row = h(
    "li",
    { className: "row" },
    h("div", { className: "text" }, h("div", { className: "title" }, song.title), h("div", { className: "subtitle" }, author ? avatar(author) : null, h("span", {}, kind))),
    hasChart(song) && h("span", { className: "charted", title: "Clean chart" }, icon("chart")),
    star,
  );
  row.onclick = () => open(song);
  return row;
}
