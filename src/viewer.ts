import type { Song } from "./catalog";
import { chartName, hasChart } from "./charts";
import { fill, h, icon } from "./dom";
import { favourites, isFavourite, toggleFavourite, type Opened } from "./library";
import { createPopovers, menuItem, type MenuItem } from "./popover";
import type { MakeStage, Stage } from "./stage";

type Options = {
  song: Song;
  opened: Opened;
  makeStage: MakeStage;
  open: (opened: Opened) => void;
  moved: (opened: Opened) => void;
  close: () => void;
  shuffle: () => void;
};

export function viewer({ song, opened, makeStage, open, moved, close, shuffle }: Options) {
  const popovers = createPopovers();
  const title = h("span", { className: "title" });
  const subtitle = h("div", { className: "subtitle" });
  const heading = h("button", { className: "heading" }, h("div", { className: "name-line" }, title, icon("down")), subtitle);
  const star = h("button", { className: "star", ariaLabel: "Favourite", onclick: () => toggleFavourite(song) });
  const back = h("button", { className: "back", ariaLabel: "Back", onclick: close }, icon("back"));
  const leading = h("div", { className: "actions" });
  const trailing = h("div", { className: "actions" });
  const random = h("button", { className: "random", ariaLabel: "Random song", onclick: shuffle }, icon("shuffle"));
  const view = h("button", { className: "view", ariaLabel: "View" }, icon("view"));
  const versionsMenu = h("div", { className: "menu middle", ariaLabel: "Versions" });
  const viewMenu = h("div", { className: "menu panel", ariaLabel: "View" });
  const menuOf = (items: MenuItem[]) => items.map((item) => menuItem({ ...item, select: () => (popovers.close(), item.select()) }));
  popovers.attach(heading, versionsMenu, () => versionsMenu.replaceChildren(...menuOf(versions())));
  popovers.attach(view, viewMenu, () => {
    const { layouts, layers } = stage!.view();
    viewMenu.replaceChildren(...menuOf(layouts), ...(layers.length ? [h("div", { className: "layers" }, ...layers)] : []));
  });

  const bar = h("header", { className: "bar" }, leading, heading, trailing, versionsMenu, viewMenu);
  const root = h("div", { className: "viewer" }, bar);
  root.addEventListener("animationend", (event) => event.target === root && root.classList.remove("entering"));
  popovers.guard(root);

  let stage: Stage | undefined;

  function versions(): MenuItem[] {
    const own = stage?.versions?.() ?? (hasChart(song) ? [{ label: chartName(song), leading: icon("chart"), select: () => open({ chart: true }) }] : []);
    const scans = song.scans.map((scan) => ({
      label: scan.book.name,
      leading: icon("books"),
      checked: !opened.chart && scan === opened.scan,
      select: () => open({ chart: false, scan, page: scan.page }),
    }));
    return [...own, ...scans];
  }

  function refresh() {
    if (!stage) return;
    const editing = stage.editing?.();
    fill(leading, editing?.leading ?? [back]);
    fill(trailing, editing?.trailing ?? [random, view, star]);
    const names = stage.heading();
    title.textContent = names.title;
    subtitle.textContent = names.subtitle;
    const favourite = isFavourite(song);
    star.replaceChildren(icon(favourite ? "starred" : "star"));
    star.classList.toggle("on", favourite);
    const items = versions();
    heading.disabled = editing !== undefined || (items.length < 2 && !items.some(({ note }) => note));
    view.classList.toggle("on", stage.view().isChanged);
  }

  const current = makeStage({ refresh, popovers, moved, close });
  stage = current;
  root.append(current.element);
  if (current.footer) root.append(current.footer);

  const zoomed = () => (visualViewport?.scale ?? 1) > 1.01;
  const tap = (event: MouseEvent) => {
    if (zoomed() || current.editing?.() || (event.target as Element).closest("button")) return;
    const x = event.clientX / window.innerWidth;
    if ((x < 0.25 && current.advance(-1)) || (x > 0.75 && current.advance(1))) return;
    root.classList.toggle("chrome-hidden");
  };
  current.element.addEventListener("click", tap);
  current.element.addEventListener("click", (event) => {
    if (!root.classList.contains("chrome-hidden")) return;
    event.stopPropagation();
    tap(event);
  }, true);

  const onKey = (event: KeyboardEvent) => {
    if ((event.target as Element).closest?.("input, select, textarea, dialog")) return;
    if (current.editing?.()) return current.type?.(event);
    if (["ArrowRight", "PageDown", " "].includes(event.key)) event.preventDefault(), current.advance(1);
    if (["ArrowLeft", "PageUp"].includes(event.key)) event.preventDefault(), current.advance(-1);
    if (event.key === "Escape" && !popovers.close()) close();
  };
  window.addEventListener("keydown", onKey);
  const unsubscribe = favourites.subscribe(refresh);
  refresh();
  moved(opened);

  return {
    element: root,
    destroy(animated: boolean) {
      window.removeEventListener("keydown", onKey);
      unsubscribe();
      current.destroy();
      if (!animated) return root.remove();
      root.classList.remove("entering");
      root.classList.add("leaving");
      root.addEventListener("animationend", (event) => event.target === root && root.remove());
    },
  };
}
