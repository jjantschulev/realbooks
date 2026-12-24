import "./styles.css";
import { isIn, onAccount, refreshAccount } from "./account";
import { loadCatalog, type Catalog, type Song } from "./catalog";
import { chartsReady, hasChart, onCharted, refreshCharted } from "./charts";
import { cleanChart } from "./clean";
import { gate } from "./gate";
import { home } from "./home";
import { importDeviceData } from "./import";
import { CHART, favourites, placeOf, remember, type Opened } from "./library";
import { keepOffline, registerOffline } from "./offline";
import { pager } from "./pager";
import { bandSettings, practice } from "./settings";
import { persistStorage } from "./storage";
import { startSync } from "./sync";
import { toast } from "./toast";
import { viewer } from "./viewer";

const CALM = 1500;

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

  let waiting = 0;
  const keep = () => {
    clearTimeout(waiting);
    waiting = window.setTimeout(() => void keepOffline(catalog).catch((error) => console.error("Some songs are not kept offline", error)), CALM);
  };
  [favourites, bandSettings, practice].forEach((store) => store.subscribe(keep));
  onCharted(keep);
  keep();
}

window.addEventListener("storage-failed", () => toast("This device did not save your change"));

async function boot() {
  importDeviceData();
  const [catalogReady, fresh] = [loadCatalog(), refreshAccount().catch((error) => console.warn("The account is not refreshed", error))];
  if (!isIn()) await fresh;
  const opened = isIn();
  onAccount(() => isIn() !== opened && location.reload());
  if (!opened) return app.replaceChildren(gate());

  void startSync();
  const [catalog] = await Promise.all([catalogReady, chartsReady()]);
  start(catalog);
  void persistStorage();
  refreshCharted().catch((error) => console.error("The list of clean charts is not updated", error));
  registerOffline().catch((error) => console.error("Offline mode is not available", error));
}

void boot();
