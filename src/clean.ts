import type { Song } from "./catalog";
import { composerOf, loadChart } from "./charts";
import { h, icon } from "./dom";
import type { MakeStage, Stage } from "./stage";

export const loadChartStage = () => import("./chart-stage");
export const loadChartFonts = () => Promise.all(["Petaluma", "Petaluma Script"].map((family) => document.fonts.load(`10px "${family}"`)));

export const cleanChart = (song: Song, { variation, startEditing }: { variation?: string; startEditing: boolean }): MakeStage => (frame) => {
  const element = h("div", { className: "clean" });
  const footer = h("footer", { className: "toolbar" });
  let inner: Stage | undefined;
  let gone = false;

  async function load() {
    element.replaceChildren(h("div", { className: "spinner" }));
    try {
      const [{ chartStage }, file] = await Promise.all([loadChartStage(), loadChart(song.slug), loadChartFonts()]);
      if (gone) return;
      inner = chartStage(song, file, { element, footer, variation, startEditing: startEditing && file.editable })(frame);
      frame.refresh();
    } catch (error) {
      console.error(error);
      if (!gone) element.replaceChildren(h("button", { className: "retry shown", ariaLabel: "Try again", onclick: load }, icon("retry")));
    }
  }
  void load();

  return {
    element,
    footer,
    heading: () => inner?.heading() ?? { title: song.title, subtitle: composerOf(song) ?? "" },
    display: () => inner?.display() ?? { icon: "fit", items: [] },
    versions: () => inner?.versions?.() ?? [{ label: "Clean Chart", leading: icon("chart"), checked: true, select: () => undefined }],
    advance: (direction) => inner?.advance(direction) ?? false,
    editing: () => inner?.editing?.(),
    type: (event) => inner?.type?.(event),
    destroy() {
      gone = true;
      inner?.destroy();
    },
  };
};
