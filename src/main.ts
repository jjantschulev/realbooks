import "./styles.css";
import { checkAuth, signIn } from "./auth";
import { loadCatalog, type Catalog, type Chart, type Song } from "./catalog";
import { h, icon } from "./dom";
import { home } from "./home";
import { importFirstLibrary, library, placeOf } from "./library";
import { registerOffline, saveFavourites } from "./offline";
import { persistStorage } from "./storage";
import { viewer } from "./viewer";

const app = document.getElementById("app")!;

const chartUrl = (chart: Chart) => `/s/${chart.song.slug}/${chart.book.id}`;

function route(catalog: Catalog, path: string): Chart | undefined {
  const [, kind, slug, bookId] = path.split("/");
  if (kind !== "s") return undefined;
  const song = catalog.song(slug);
  if (!song) return undefined;
  if (bookId) return song.charts.find((chart) => chart.book.id === bookId);
  return placeOf(song).chart;
}

function start(catalog: Catalog) {
  importFirstLibrary(catalog);
  let open: ReturnType<typeof viewer> | null = null;

  const render = () => {
    const previous = open;
    open = null;
    const chart = route(catalog, location.pathname);
    previous?.destroy(!chart);
    if (!chart) {
      if (location.pathname !== "/") history.replaceState(null, "", "/");
      return;
    }
    const place = placeOf(chart.song);
    const page = (history.state as { page?: number } | null)?.page ?? (place.chart === chart ? place.page : chart.page);
    open = viewer(catalog, chart, page, {
      close,
      switchTo: (other) => navigate(other, other.page, true),
      shuffle: () => {
        const song = homeView.random(chart.song);
        if (song) openSong(song, true);
      },
    });
    if (!previous) open.element.classList.add("entering");
    app.append(open.element);
  };

  const navigate = (chart: Chart, page = chart.page, replace = false) => {
    const state = { page, inApp: true };
    if (replace) history.replaceState(state, "", chartUrl(chart));
    else history.pushState(state, "", chartUrl(chart));
    render();
  };

  const close = () => {
    if ((history.state as { inApp?: boolean } | null)?.inApp) history.back();
    else history.replaceState(null, "", "/"), render();
  };

  const openSong = (song: Song, replace = false) => {
    const { chart, page } = placeOf(song);
    navigate(chart, page, replace);
  };
  const homeView = home(catalog, (song) => openSong(song));
  app.replaceChildren(homeView.element);
  window.addEventListener("popstate", render);
  render();

  library.subscribe(() => saveFavourites(catalog));
  saveFavourites(catalog);
}

function login(onSuccess: () => void) {
  const input = h("input", { type: "password", placeholder: "Password", autocomplete: "current-password", autofocus: true });
  input.setAttribute("aria-label", "Password");
  const form = h(
    "form",
    { className: "login" },
    h("img", { src: "/icon-192.png", alt: "", className: "logo" }),
    h("div", { className: "field" }, input, h("button", { type: "submit", ariaLabel: "Open" }, icon("back"))),
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (await signIn(input.value)) return onSuccess();
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    input.select();
  };
  app.replaceChildren(form);
  input.focus();
}

window.addEventListener("storage-failed", () => {
  const toast = h("div", { className: "toast" }, "This device did not save your change");
  document.body.append(toast);
  setTimeout(() => toast.remove(), 4000);
});

async function boot() {
  const [state, catalog] = await Promise.all([checkAuth(), loadCatalog()]);
  const run = () => {
    start(catalog);
    persistStorage();
    registerOffline().catch((error) => console.error("Offline mode is not available", error));
  };
  if (state === "locked") login(run);
  else run();
}

boot();
