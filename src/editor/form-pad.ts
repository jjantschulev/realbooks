import { h, icon } from "../dom";
import { barTicks, JUMPS, meters, type Bar, type Chart, type Jump } from "../music/chart";
import { TICKS } from "../music/duration";
import { addBars, canEnd, copyMusic, isRepeated, pasteMusic, pickupOf, removeBars, sectionAround, setBarline, setEnding, setJump, setPickup, setRepeat, setSection, setSign, setSigns, untilNext, type Music, type Range } from "../music/edit/form";
import { canJump } from "../music/edit/tidy";
import { readSketch } from "../sheet/engrave";
import type { Box } from "../sheet/shapes";
import { group, key, line, type MakePad } from "./pad";
import { keyOptions, picker, timeOptions } from "./pickers";
import { sign } from "./signs";

const SECTION = /^section (\d+)$/;
const SECTIONS = ["A", "B", "C", "D", "Intro", "Verse", "Interlude", "Ending"];
const ENDINGS = [1, 2, 3];
const ANYWHERE = Infinity;
const HALF = TICKS / 2;

let clipboard: Music[] = [];

const beats = (ticks: number) => (ticks === HALF ? "½" : `${Math.floor(ticks / TICKS)}${ticks % TICKS ? "½" : ""}`);

export const formPad: MakePad = (desk, view) => {
  let range: Range = { from: desk.focus.cursor.bar, to: desk.focus.cursor.bar };

  const firstBar = () => (desk.chart.bars[0].pickup ? 1 : 0);
  const bars = () => desk.chart.bars;
  const first = (): Bar => bars()[range.from];

  function choose({ from, to }: Range) {
    range = { from: Math.max(firstBar(), Math.min(from, to)), to: Math.max(from, to) };
    desk.move({ cursor: { bar: range.from, tick: 0 } });
  }

  function settle() {
    const last = bars().length - 1;
    const { bar } = desk.focus.cursor;
    if (bar < range.from || bar > range.to) range = { from: bar, to: bar };
    range = { from: Math.max(firstBar(), Math.min(range.from, last)), to: Math.max(firstBar(), Math.min(range.to, last)) };
  }

  function write(chart: Chart, next: Range = range) {
    range = next;
    desk.write(chart, { cursor: { bar: next.from, tick: 0 } });
  }

  const count = () => range.to - range.from + 1;
  const add = key("", () => write(addBars(desk.chart, range.to, count()), { from: range.to + 1, to: range.to + count() }), { className: "text" });
  const copy = key(icon("copy"), () => {
    clipboard = copyMusic(desk.chart, range);
    show();
  }, { name: "Copy bars" });
  const paste = key(icon("paste"), () => write(pasteMusic(desk.chart, range.from, clipboard), { from: range.from, to: range.from + clipboard.length - 1 }), { name: "Paste bars" });
  const remove = key(icon("trash"), () => write(removeBars(desk.chart, range), { from: range.from, to: range.from }), { name: "Delete bars", className: "danger" });

  const sections = SECTIONS.map((name) => ({ name, ...key(name, () => write(setSection(desk.chart, range.from, first().section === name ? undefined : name))) }));
  const repeat = key(icon("repeat"), () => write(setRepeat(desk.chart, range, !isRepeated(desk.chart, range))), { name: "Repeat" });
  const endings = ENDINGS.map((ending) => ({ ending, ...key(`${ending}.`, () => write(setEnding(desk.chart, range, first().ending === ending ? undefined : ending)), { name: `Ending ${ending}` }) }));
  const double = key(icon("double"), () => write(setBarline(desk.chart, range.to, bars()[range.to].barline === "double" ? undefined : "double")), { name: "Double bar" });
  const signs = ([["segno", sign("segno"), "Segno"], ["coda", sign("coda"), "Coda"], ["toCoda", h("span", { className: "to-coda" }, "To ", sign("coda")), "To Coda"], ["fine", "Fine", "Fine"]] as const).map(([field, label, name]) => {
    const at = () => (field === "segno" || field === "coda" ? range.from : range.to);
    return { field, at, ...key(label, () => write(setSign(desk.chart, at(), field, !bars()[at()][field])), { name }) };
  });

  const jump = picker("Jump", (value) => write(setJump(desk.chart, range.to, (value || undefined) as Jump | undefined)));
  const signature = picker("Key", (value) => write(setSigns(desk.chart, untilNext(desk.chart, range, "key"), { key: value })));
  const time = picker("Time", (value) => write(setSigns(desk.chart, untilNext(desk.chart, range, "time"), { time: value })));
  const pickup = picker("Pickup", (value) => {
    const next = setPickup(desk.chart, Number(value));
    const moved = next.bars.length - bars().length;
    write(next, { from: range.from + moved, to: range.to + moved });
  });

  function show() {
    settle();
    const { bars: all } = desk.chart;
    const meter = meters(desk.chart)[range.from];
    add.show({ label: count() === 1 ? "+ Bar" : `+ ${count()} Bars` });
    paste.show({ ready: clipboard.length > 0 });
    sections.forEach(({ name, show: display }) => display({ on: first().section === name }));
    repeat.show({ on: isRepeated(desk.chart, range) });
    endings.forEach(({ ending, show: display }) => display({ on: first().ending === ending, ready: first().ending === ending || canEnd(desk.chart, range, ending) }));
    double.show({ on: all[range.to].barline === "double", ready: all[range.to].barline !== "final" && all[range.to].repeat !== "end" && all[range.to].repeat !== "both" });
    signs.forEach(({ field, at, show: display }) => display({ on: all[at()][field] === true, ready: field !== "toCoda" || all.some(({ coda }) => coda) }));
    jump.show([{ value: "", name: "None" }, ...JUMPS.filter((each) => canJump(all, each)).map((each) => ({ value: each, name: each }))], all[range.to].jump ?? "");
    signature.show(keyOptions(meter.key), meter.key);
    time.show(timeOptions(meter.time), meter.time);
    const lengths = Array.from({ length: barTicks(desk.chart.time) / HALF }, (_, at) => at * HALF);
    pickup.show(lengths.map((ticks) => ({ value: String(ticks), name: ticks ? `${beats(ticks)} ${ticks <= TICKS ? "beat" : "beats"}` : "None" })), String(pickupOf(desk.chart)));
  }

  const areas = h("div", {});
  const handle = (edge: keyof Range) => {
    const element = h("div", { className: `handle ${edge}` });
    element.addEventListener("pointerdown", (event) => {
      element.setPointerCapture(event.pointerId);
      const drag = (move: PointerEvent) => {
        const bar = view.nearestBar(view.pointAt(move), ANYWHERE);
        if (bar === undefined || bar === range[edge]) return;
        if (edge === "from" ? bar <= range.to : bar >= range.from) choose({ ...range, [edge]: bar });
      };
      const drop = () => element.removeEventListener("pointermove", drag);
      element.addEventListener("pointermove", drag);
      element.addEventListener("pointerup", drop, { once: true });
      element.addEventListener("pointercancel", drop, { once: true });
    });
    return element;
  };
  const [start, end] = [handle("from"), handle("to")];

  return {
    tools: [group([add], "add"), group([copy, paste, remove], "moves")],
    keys: [
      line("sections", group(sections)),
      line("signs", group([repeat, ...endings, double]), group(signs)),
      line("pickers", signature.element, time.element, pickup.element, jump.element),
    ],
    marks: [areas, start, end],
    start: () => desk.move({ cursor: desk.focus.cursor }),
    read: () => readSketch(desk.chart),
    show,
    mark() {
      settle();
      const boxes = Array.from({ length: count() }, (_, at) => view.bar(range.from + at)).filter((box): box is Box => box !== undefined);
      const rows = [...Map.groupBy(boxes, ({ top }) => top).values()].map((row): Box => ({ ...row[0], right: row.at(-1)!.right }));
      areas.replaceChildren(...rows.map((row) => {
        const area = h("div", { className: "selection" });
        view.place(area, row, { x: 0, y: 0.8 });
        return area;
      }));
      const [top, bottom] = [rows[0], rows.at(-1)];
      view.place(start, top && { ...top, right: top.left }, { x: 0, y: 0.8 });
      view.place(end, bottom && { ...bottom, left: bottom.right }, { x: 0, y: 0.8 });
      view.reveal(top);
    },
    tap(point) {
      const section = view.nearestSpot(point, (name) => SECTION.test(name));
      if (section) return choose(sectionAround(desk.chart, Number(section.match(SECTION)![1])));
      const bar = view.nearestBar(point);
      if (bar !== undefined) choose({ from: bar, to: bar });
    },
    type(pressed) {
      const shift = (by: number) => {
        const bar = Math.min(bars().length - 1, Math.max(firstBar(), range.from + by));
        choose({ from: bar, to: bar });
      };
      const actions: Record<string, () => void> = { ArrowLeft: () => shift(-1), ArrowRight: () => shift(1), Backspace: () => remove.element.click(), Delete: () => remove.element.click(), Enter: () => add.element.click() };
      actions[pressed]?.();
      return pressed in actions;
    },
  };
};
