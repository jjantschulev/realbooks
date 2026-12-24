import "./styles.css";
import { checkAuth, signIn } from "./auth";
import { loadCatalog, type Catalog, type Song } from "./catalog";
import { chartsReady, hasChart, onCharted, refreshCharted } from "./charts";
import { cleanChart } from "./clean";
import { h, icon } from "./dom";
import { home } from "./home";
import { CHART, importFirstLibrary, library, placeOf, remember, type Opened } from "./library";
import { registerOffline, saveFavourites } from "./offline";
import { pager } from "./pager";
import { persistStorage } from "./storage";
import { toast } from "./toast";
import { viewer } from "./viewer";

const app = document.getElementById("app")!;

type View = { song: Song; opened: Opened };
type Visit = { page?: number; inApp?: boolean };

const visit = () => (history.state ?? {}) as Visit;

function urlOf({ song, opened }: View) {
  const version = opened.chart ? [CHART, opened.variation] : [opened.scan.book.id];
  return ["/s", song.slug, ...version.filter(Boolean)].join("/");
}

function viewAt(catalog: Catalog, path: string): View | undefined {
  const [, kind, slug, version, variation] = path.split("/");
  const song = kind === "s" ? catalog.song(slug) : undefined;
  if (!song) return undefined;
  const place = placeOf(song);
  if (version === CHART && hasChart(song)) return { song, opened: { chart: true, variation } };
  if (!version || version === CHART) return { song, opened: place };
  const scan = song.scans.find(({ book }) => book.id === version);
  if (!scan) return undefined;
  const page = visit().page ?? (!place.chart && place.scan === scan ? place.page : scan.page);
  return { song, opened: { chart: false, scan, page } };
}

function start(catalog: Catalog) {
  importFirstLibrary(catalog);
  let current: ReturnType<typeof viewer> | undefined;

  function render() {
    const previous = current;
    current = undefined;
    const view = viewAt(catalog, location.pathname);
    previous?.destroy(!view);
    if (!view) {
      if (location.pathname !== "/") history.replaceState(null, "", "/");
      return;
    }
    const { song, opened } = view;
    current = viewer({
      song,
      opened,
      makeStage: opened.chart ? cleanChart(song, opened.variation) : pager(catalog, opened.scan, opened.page),
      open: (other) => navigate({ song, opened: other }, true),
      moved(to) {
        remember(song, to);
        history.replaceState({ ...visit(), page: to.chart ? undefined : to.page }, "", urlOf({ song, opened: to }));
      },
      close,
      shuffle() {
        const next = homeView.random(song);
        if (next) navigate({ song: next, opened: placeOf(next) }, true);
      },
    });
    if (!previous) current.element.classList.add("entering");
    app.append(current.element);
  }

  function navigate(view: View, replace = false) {
    const state: Visit = { page: view.opened.chart ? undefined : view.opened.page, inApp: true };
    history[replace ? "replaceState" : "pushState"](state, "", urlOf(view));
    render();
  }

  function close() {
    if (visit().inApp) return history.back();
    history.replaceState(null, "", "/");
    render();
  }

  const homeView = home(catalog, (song) => navigate({ song, opened: placeOf(song) }));
  app.replaceChildren(homeView.element);
  window.addEventListener("popstate", render);
  render();

  const save = () => void saveFavourites(catalog).catch((error) => console.error("A favourite is not saved offline", error));
  library.subscribe(save);
  onCharted(save);
  save();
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

window.addEventListener("storage-failed", () => toast("This device did not save your change"));

async function boot() {
  const [state, catalog] = await Promise.all([checkAuth(), loadCatalog()]);
  const run = async () => {
    await chartsReady();
    start(catalog);
    void persistStorage();
    refreshCharted().catch((error) => console.error("The list of clean charts is not updated", error));
    registerOffline().catch((error) => console.error("Offline mode is not available", error));
  };
  if (state === "locked") login(run);
  else await run();
}

void boot();
