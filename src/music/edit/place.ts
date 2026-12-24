import { barTicks, meters, type Bar, type Chart, type Event } from "../chart.ts";
import { restsBetween } from "./lengths.ts";

export type Place = { bar: number; tick: number };
export type Written = { chart: Chart; next: Place };

export const isSamePlace = (a: Place, b: Place) => a.bar === b.bar && a.tick === b.tick;

export const isPast = (chart: Chart, { bar }: Place) => bar >= chart.bars.length;

export function moved(chart: Chart, { bar, tick }: Place, ticks: number): Place {
  const room = isPast(chart, { bar, tick }) ? Infinity : meters(chart)[bar].ticks;
  return tick + ticks < room ? { bar, tick: tick + ticks } : { bar: bar + 1, tick: 0 };
}

export const withBar = (chart: Chart, index: number, bar: Bar): Chart => ({ ...chart, bars: chart.bars.map((each, at) => (at === index ? bar : each)) });

export function grown(chart: Chart, bars: number): Chart {
  const missing = bars - chart.bars.length;
  if (missing <= 0) return chart;
  const last = chart.bars.length - 1;
  const isFinal = chart.bars[last].barline === "final";
  const { barline, ...open } = chart.bars[last];
  const added = Array.from({ length: missing }, (_, at): Bar => (isFinal && at === missing - 1 ? { barline: "final" } : {}));
  return { ...chart, bars: [...chart.bars.slice(0, last), isFinal ? open : chart.bars[last], ...added] };
}

export const emptyBar = (time: string): Event[] => restsBetween(0, barTicks(time), time)!;
