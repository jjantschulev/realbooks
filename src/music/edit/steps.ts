import { meters, type Chart } from "../chart.ts";
import { TICKS } from "../duration.ts";
import { tickOf } from "./chords.ts";
import { soundsIn } from "./notes.ts";
import type { Place } from "./place.ts";

export type Stops = (chart: Chart, bar: number) => number[];

export const beatOf = (time: string) => (time.endsWith("/8") ? TICKS * 1.5 : TICKS);

const grid = (ticks: number, step: number) => Array.from({ length: Math.ceil(ticks / step) }, (_, at) => at * step);

export const chordStops = (step: number): Stops => (chart, bar) =>
  [...new Set([...grid(meters(chart)[bar].ticks, step), ...(chart.bars[bar].chords ?? []).map(tickOf)])].sort((a, b) => a - b);

export const noteStops: Stops = (chart, bar) => {
  const { notes } = chart.bars[bar];
  const { ticks, time } = meters(chart)[bar];
  return notes ? soundsIn(notes).map(({ from }) => from) : grid(ticks, beatOf(time));
};

export function stopAt(chart: Chart, stops: Stops, { bar, tick }: Place): Place {
  return { bar, tick: stops(chart, bar).findLast((stop) => stop <= tick) ?? 0 };
}

export function stopAfter(chart: Chart, stops: Stops, { bar, tick }: Place): Place {
  if (bar >= chart.bars.length) return { bar, tick };
  const next = stops(chart, bar).find((stop) => stop > tick);
  return next === undefined ? { bar: bar + 1, tick: 0 } : { bar, tick: next };
}

export function stopBefore(chart: Chart, stops: Stops, { bar, tick }: Place): Place {
  const inside = bar < chart.bars.length ? stops(chart, bar).findLast((stop) => stop < tick) : undefined;
  if (inside !== undefined) return { bar, tick: inside };
  return bar === 0 ? { bar, tick } : { bar: bar - 1, tick: stops(chart, bar - 1).at(-1) ?? 0 };
}
