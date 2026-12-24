import type { Bar, ChordEvent } from "../../src/music/chart.ts";
import { keyOf } from "./key-finder.ts";
import { sounded, squeeze, type Tune } from "./tune.ts";

const PHRASE = 8;
const TURNAROUND = 2;
const LETTERS = "ABCDEFGH";

const print = ({ chords = [], time }: Bar) => JSON.stringify([time, chords.map(({ beat, symbol }) => [beat, symbol])]);

function matches(prints: string[], one: number, other: number, length: number): boolean {
  for (let at = 0; at < length - Math.min(TURNAROUND, length / 4); at++) if (prints[one + at] !== prints[other + at]) return false;
  return true;
}

function once(bars: Bar[]): Bar[] {
  const prints = bars.map(print);
  for (let period = PHRASE; period <= bars.length / 2; period += 2) {
    if (bars.length % period !== 0) continue;
    const isLoop = Array.from({ length: bars.length / period - 1 }, (_, turn) => (turn + 1) * period).every((start) => matches(prints, 0, start, period));
    if (isLoop) return bars.slice(0, period);
  }
  return bars;
}

export function lettered(bars: Bar[]): Bar[] {
  if (bars.length % PHRASE !== 0 || bars.length === PHRASE) return bars.map((bar, at) => (at ? bar : { ...bar, section: "A" }));
  const prints = bars.map(print);
  const starts: number[] = [];
  return bars.map((bar, at) => {
    const last = (at + 1) % PHRASE === 0 && at + 1 < bars.length;
    if (at % PHRASE) return { ...bar, ...(last && { barline: "double" as const }) };
    const known = starts.findIndex((start) => matches(prints, start, at, PHRASE));
    if (known < 0) starts.push(at);
    const letter = LETTERS[known < 0 ? starts.length - 1 : known];
    return { ...bar, ...(letter && { section: letter }) };
  });
}

const isSilent = ({ chords = [] }: Bar) => chords.every(({ symbol }) => symbol === "N.C.");

export function trimmed(bars: Bar[]): Bar[] {
  const first = bars.findIndex((bar) => !isSilent(bar));
  const last = bars.findLastIndex((bar) => !isSilent(bar));
  return first < 0 ? [] : bars.slice(first, last + 1);
}

export type Written = Omit<Tune, "key" | "bars"> & { key?: string };

export function written(facts: Written, barsIn: (key: string) => Bar[], shape = (bars: Bar[]) => lettered(once(bars))): Tune {
  const key = facts.key ?? keyOf(sounded(barsIn("C")), facts.time);
  const bars = shape(trimmed(sounded(barsIn(key))));
  const finished = bars.map((bar, at) => (at === bars.length - 1 ? { ...bar, barline: "final" as const } : bar));
  return { ...facts, key, bars: squeeze(sounded(finished)) };
}

export function inBars(events: { bar: number; event: ChordEvent }[], length: number): Bar[] {
  const bars: ChordEvent[][] = Array.from({ length }, () => []);
  for (const { bar, event } of events) if (bar < length && !(bars[bar].at(-1)?.beat! >= event.beat)) bars[bar].push(event);
  return bars.map((chords) => (chords.length ? { chords } : {}));
}
