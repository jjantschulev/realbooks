import type { Bar, Chart, ChordEvent } from "./chart.ts";
import { meters } from "./chart.ts";
import { parseChord, shiftSymbol, transposeSymbol } from "./chord.ts";
import { TICKS, tickOfBeat } from "./duration.ts";
import type { Interval } from "./pitch.ts";
import { spansOf } from "./timeline.ts";

export type Changes = Record<string, ChordEvent[]>;
export type Variation = { id: string; name: string; chords: Changes };
export type SharedVariation = Variation & { author: { name: string; picture: string | null }; mine: boolean };

export function applyChanges(chart: Chart, changes: Changes): Chart {
  const spans = spansOf(chart);
  const bars = chart.bars.map((bar, index): Bar => {
    const changed = changes[index];
    if (changed) return { ...bar, chords: changed };
    const [first] = spans[index];
    return changes[index - 1] && first?.continued ? { ...bar, chords: [{ beat: 1, symbol: first.symbol }, ...(bar.chords ?? [])] } : bar;
  });
  return { ...chart, bars };
}

export const chordsIn = (chart: Chart, bar: number): ChordEvent[] =>
  spansOf(chart)[bar].map(({ at, symbol, optional }) => ({ beat: at / TICKS + 1, symbol, ...(optional && { optional }) }));

const mapSymbols = (changes: Changes, move: (symbol: string) => string): Changes =>
  Object.fromEntries(Object.entries(changes).map(([bar, chords]) => [bar, chords.map((chord) => ({ ...chord, symbol: move(chord.symbol) }))]));

export const toReadingKey = (changes: Changes, interval: Interval) => mapSymbols(changes, (symbol) => transposeSymbol(symbol, interval));
export const toOriginalKey = (changes: Changes, interval: Interval) => mapSymbols(changes, (symbol) => shiftSymbol(symbol, interval));

export const NAME_LIMIT = 60;

export function problemsInVariation(chart: Chart, { name, chords }: Omit<Variation, "id">): string[] {
  if (typeof name !== "string" || !name.trim() || name.length > NAME_LIMIT) return [`the name must have 1 to ${NAME_LIMIT} characters`];
  return problemsInChanges(chart, chords);
}

export function carryChanges(changes: Changes, before: Chart, after: Chart): Changes {
  const [old, now] = [before.bars.map((bar) => JSON.stringify(bar)), after.bars.map((bar) => JSON.stringify(bar))];
  const shorter = Math.min(old.length, now.length);
  const head = old.findIndex((bar, at) => bar !== now[at]);
  const same = head < 0 ? shorter : Math.min(head, shorter);
  let tail = 0;
  while (tail < shorter - same && old.at(-1 - tail) === now.at(-1 - tail)) tail++;
  const moved = (bar: number) => (bar < old.length - tail ? bar : bar + now.length - old.length);
  const kept = Object.entries(changes).flatMap(([bar, chords]) => {
    const to = String(old.length === now.length ? bar : moved(Number(bar)));
    return problemsInChanges(after, { [to]: chords }).length ? [] : [[to, chords] as const];
  });
  return Object.fromEntries(kept);
}

function problemsInChanges(chart: Chart, chords: Changes): string[] {
  if (typeof chords !== "object" || chords === null || Array.isArray(chords)) return ["the chords must be grouped by bar"];
  const timing = meters(chart);
  return Object.entries(chords).flatMap(([bar, events]) => {
    const meter = timing[Number(bar)];
    if (!meter) return [`bar ${bar} does not exist`];
    if (!Array.isArray(events) || events.length === 0) return [`bar ${bar} needs a chord`];
    return events.flatMap(({ beat, symbol }, at) => {
      if (typeof beat !== "number" || (at === 0 ? beat !== 1 : !(beat > events[at - 1].beat)) || tickOfBeat(beat) >= meter.ticks) return [`bar ${bar}: the beats must start at 1, rise and stay in the bar`];
      try {
        parseChord(symbol);
        return [];
      } catch (error) {
        return [`bar ${bar}: ${(error as Error).message}`];
      }
    });
  });
}
