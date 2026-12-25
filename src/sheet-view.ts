import { h } from "./dom";
import type { Reading } from "./sheet/engrave";
import { printToFit, printToWidth, type Print } from "./sheet/fit";
import { toSvg } from "./sheet/paint";
import { spotsOf, type Box } from "./sheet/shapes";
import type { Columns } from "./sheet/system";

export type Point = { x: number; y: number };
export type Fit = "page" | "width";
export type SheetView = ReturnType<typeof sheetView>;

const REACH = 0.8;
const AROUND = 4;

const distance = ({ left, right, top, bottom }: Box, { x, y }: Point) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));

function between(columns: Columns, value: number, from: 0 | 1): number {
  const to = from === 0 ? 1 : 0;
  const after = columns.findIndex((column) => column[from] >= value);
  if (after === 0) return columns[0][to];
  const [a, b] = after < 0 ? columns.slice(-2) : [columns[after - 1], columns[after]];
  if (!b) return a[to];
  const share = Math.min(1, (value - a[from]) / (b[from] - a[from] || 1));
  return a[to] + (b[to] - a[to]) * share;
}

export function sheetView() {
  const ink = h("div", { className: "ink" });
  const marks = h("div", { className: "marks" });
  const paper = h("div", { className: "paper" }, marks, ink);
  const pane = h("div", { className: "pane" }, paper);
  let print: Print | undefined;
  let spots = new Map<string, Box>();

  const room = () => pane.clientHeight - parseFloat(getComputedStyle(pane).paddingBottom);

  function draw(reading: Reading, fit: Fit): boolean {
    const size = { width: pane.clientWidth, height: room() };
    if (!size.width || !size.height) return false;
    print = fit === "width" ? printToWidth(reading, size.width) : printToFit(reading, size);
    const { page, space, margin } = print;
    spots = spotsOf(page.shapes);
    ink.innerHTML = toSvg(page, margin);
    paper.style.width = `${(page.width + margin.x * 2) * space}px`;
    paper.style.height = `${(page.height + margin.y * 2) * space}px`;
    return true;
  }

  function place(element: HTMLElement, box: Box | undefined, around: Point = { x: 0, y: 0 }) {
    element.hidden = !box || !print;
    if (!box || !print) return;
    const { space, margin } = print;
    const [left, top] = [(box.left + margin.x - around.x) * space, (box.top + margin.y - around.y) * space];
    Object.assign(element.style, { transform: `translate(${left}px, ${top}px)`, width: `${(box.right - box.left + around.x * 2) * space}px`, height: `${(box.bottom - box.top + around.y * 2) * space}px` });
  }

  function reveal(box: Box | undefined, { from = 0, to = 1 } = {}) {
    if (!box || !print || pane.scrollHeight <= pane.clientHeight + 4) return;
    const top = (box.top + print.margin.y) * print.space - pane.scrollTop;
    const bottom = (box.bottom + print.margin.y) * print.space - pane.scrollTop;
    if (top < 60 || bottom > room() * to - 20) pane.scrollTo({ top: pane.scrollTop + top - Math.max(60, room() * from), behavior: "smooth" });
  }

  function pointAt({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const { left, top } = paper.getBoundingClientRect();
    const { space, margin } = print!;
    return { x: (clientX - left) / space - margin.x, y: (clientY - top) / space - margin.y };
  }

  function nearestSpot(point: Point, isWanted: (spot: string) => boolean, reach = REACH): string | undefined {
    const near = [...spots].filter(([spot]) => isWanted(spot)).map(([spot, box]) => [spot, distance(box, point)] as const).filter(([, far]) => far <= reach);
    return near.sort(([, a], [, b]) => a - b)[0]?.[0];
  }

  function nearestBar(point: Point, reach = AROUND): number | undefined {
    const near = [...(print?.page.bars ?? [])].map(([bar, box]) => [bar, distance(box, point)] as const).filter(([, far]) => far <= reach);
    return near.sort(([, a], [, b]) => a - b)[0]?.[0];
  }

  return {
    element: pane,
    marks,
    draw,
    place,
    reveal,
    pointAt,
    nearestSpot,
    nearestBar,
    spot: (name: string) => spots.get(name),
    bar: (index: number) => print?.page.bars.get(index),
    xOf: (bar: number, tick: number) => between(print!.page.columns.get(bar)!, tick, 0),
    tickOf: (bar: number, x: number) => between(print!.page.columns.get(bar)!, x, 1),
    space: () => print?.space ?? 1,
  };
}
