import { segments } from "../controls";
import { h, icon } from "../dom";
import type { Chart } from "../music/chart";
import type { Place } from "../music/edit/place";
import type { SheetView } from "../sheet-view";
import { createDesk } from "./desk";
import { key, type MakePad, type Pad } from "./pad";

export type Tab = { name: string; pad: MakePad };
type Options = { view: SheetView; chart: Chart; at?: Place; tabs: Tab[]; lead: HTMLElement[]; changed: (chart: Chart) => void };
export type Editor = ReturnType<typeof createEditor>;

export function createEditor({ view, chart, at, tabs, lead, changed }: Options) {
  const desk = createDesk(chart, { changed, shown });
  const pads = tabs.map(({ pad }) => pad(desk, view));
  let open = pads[0];
  let drawn: { chart?: Chart; pad?: Pad } = {};

  const marks = h("div", {});
  view.marks.append(marks);
  const undo = key(icon("undo"), desk.undo, { name: "Undo" });
  const redo = key(icon("redo"), desk.redo, { name: "Redo" });
  const tabsBar = segments("Edit", tabs.map(({ name }, value) => ({ name, value })), (tab) => show(pads[tab]));
  tabsBar.show(0);
  const tools = h("div", { className: "tools" });
  const keys = h("div", { className: "keyboard" });
  const element = h("div", { className: "desk" },
    h("div", { className: "desk-line" },
      ...lead,
      tabs.length > 1 && tabsBar.element,
      tools,
    ),
    keys,
  );

  function show(pad: Pad) {
    open = pad;
    tools.replaceChildren(...pad.tools);
    keys.replaceChildren(...pad.keys);
    marks.replaceChildren(...pad.marks);
    pad.start();
  }

  function shown() {
    if (drawn.chart !== desk.chart || drawn.pad !== open) draw();
    else mark();
  }

  function draw() {
    if (!view.draw(open.read(), "width")) return;
    drawn = { chart: desk.chart, pad: open };
    mark();
  }

  function mark() {
    open.show();
    open.mark();
    undo.show({ ready: desk.canUndo() });
    redo.show({ ready: desk.canRedo() });
  }

  show(open);
  if (at) desk.pick(at);

  return {
    element,
    history: [undo.element, redo.element],
    chart: () => desk.chart,
    bar: () => Math.min(desk.focus.cursor.bar, desk.chart.bars.length - 1),
    draw,
    replace: (next: Chart) => desk.write(next),
    tap: (event: MouseEvent) => open.tap(view.pointAt(event)),
    type({ key: pressed, metaKey, ctrlKey, shiftKey }: KeyboardEvent): boolean {
      if (!metaKey && !ctrlKey) return open.type(pressed);
      if (pressed.toLowerCase() !== "z") return false;
      if (shiftKey) desk.redo();
      else desk.undo();
      return true;
    },
    destroy: () => marks.remove(),
  };
}
