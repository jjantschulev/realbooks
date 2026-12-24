import { h } from "../dom";
import type { Chart } from "../music/chart";
import { isPast, moved, type Place } from "../music/edit/place";
import type { Box } from "../sheet/shapes";
import type { SheetView } from "../sheet-view";

const BEFORE = 0.55;

export function createCaret(view: SheetView) {
  const reach = h("div", { className: "reach" });
  const line = h("div", { className: "caret" });

  function put(chart: Chart, place: Place | undefined, ticks: number, rise: number): Box | undefined {
    const last = chart.bars.length - 1;
    const bar = place && view.bar(Math.min(place.bar, last));
    if (!place || !bar) return void [reach, line].forEach((mark) => view.place(mark, undefined));
    const past = isPast(chart, place);
    const left = past ? bar.right + BEFORE : view.xOf(place.bar, place.tick) - BEFORE;
    const end = moved(chart, place, ticks);
    const right = end.bar === place.bar ? view.xOf(place.bar, end.tick) - BEFORE : bar.right;
    const box = { left, right: left, top: bar.top - rise, bottom: bar.bottom };
    view.place(line, box, { x: 0, y: 0.6 });
    view.place(reach, past ? undefined : { ...box, right }, { x: 0, y: 0.6 });
    return box;
  }
  return { marks: [reach, line], put };
}
