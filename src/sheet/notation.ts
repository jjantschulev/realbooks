import { barTicks, isNote, lands, meters, type Chart, type Event, type Mark, type Meter, writtenBars } from "../music/chart.ts";
import { parseDuration, TICKS, tripletGroups, type Duration } from "../music/duration.ts";
import { signature } from "../music/key.ts";
import { parsePitch, staffPosition } from "../music/pitch.ts";
import { spansOf } from "../music/timeline.ts";
import type { Parens } from "./chordtext.ts";
import type { GlyphName } from "./metrics.ts";

export type Item = {
  event: number;
  tick: number;
  length: Duration;
  kind: "note" | "rest" | "slash";
  y: number;
  up: boolean;
  beam?: Item[];
  accidental?: GlyphName;
  graces: { y: number; accidental?: GlyphName }[];
  marks: Mark[];
  optional: boolean;
  tie: "none" | "next" | "out";
  tiedIn: boolean;
};
export type ChordMark = { chord: number; tick: number; symbol: string; parens: Parens };
export type Measure = { index: number; meter: Meter; items: Item[]; triplets: Item[][]; chords: ChordMark[]; beats: number[]; repeatsChord: boolean };

const TOP_LINE = 38;
const MIDDLE = 2;
export const lineOf = (pitch: string) => (TOP_LINE - staffPosition(parsePitch(pitch))) / 2;

const ACCIDENTALS: Record<number, GlyphName> = { [-2]: "doubleFlat", [-1]: "flat", 0: "natural", 1: "sharp", 2: "doubleSharp" };

const beamable = ({ kind, length }: Item) => kind === "note" && length.ticks < TICKS && ["8", "16", "32"].includes(length.base);

function beamWindow(time: string, items: Item[]): number {
  const unit = Number(time.split("/")[1]);
  if (unit === 8) return TICKS * 1.5;
  const fine = items.some(({ length }) => length.base === "16" || length.base === "32");
  return ["4/4", "2/2"].includes(time) && !fine ? TICKS * 2 : TICKS;
}

const lengthOfItems = (items: Item[]) => items.reduce((sum, { length }) => sum + length.ticks, 0);

function beamsOf(items: Item[], triplets: Item[][], time: string): Item[][] {
  const groups: Item[][] = [];
  const window = beamWindow(time, items);
  const late = barTicks(time) - lengthOfItems(items);
  const wide = triplets.filter((triplet) => lengthOfItems(triplet) >= TICKS);
  const groupOf = (item: Item) => wide.find((triplet) => triplet.includes(item)) ?? Math.floor((item.tick + late) / window);
  for (const item of items) {
    const open = groups.at(-1);
    const last = open?.at(-1);
    if (!beamable(item)) groups.push([]);
    else if (last && items.indexOf(last) === items.indexOf(item) - 1 && groupOf(last) === groupOf(item)) open!.push(item);
    else groups.push([item]);
  }
  return groups.filter(({ length }) => length > 1);
}

const pointsUp = (lines: number[]) => {
  const farthest = lines.reduce((far, line) => (Math.abs(line - MIDDLE) > Math.abs(far - MIDDLE) ? line : far), MIDDLE);
  return farthest > MIDDLE;
};

export function notate(chart: Chart): Measure[] {
  const timing = meters(chart);
  const spans = spansOf(chart);
  const alterations: Map<number, number>[] = [];
  const cameFrom = (index: number): number => {
    const { ending, coda } = chart.bars[index];
    if (coda) return chart.bars.findIndex(({ toCoda }) => toCoda);
    if (!ending || ending === 1 || chart.bars[index - 1]?.ending === ending) return index - 1;
    return chart.bars.findLastIndex((bar, at) => at < index && !bar.ending);
  };
  const before = (index: number): Event | undefined => chart.bars[cameFrom(index)]?.notes?.at(-1);
  const isTiedTo = (from: Event | undefined, pitch: string) => from !== undefined && isNote(from) && from.tie === true && from.pitch === pitch;

  const written = writtenBars(chart);
  return chart.bars.map((bar, index) => {
    const meter = timing[index];
    if (index >= written) return { index, meter, ...EMPTY };
    const alters = signature(meter.key);
    const altered = new Map<number, number>();
    const sounded = new Map<number, number>();
    const previous = alterations[cameFrom(index)] ?? new Map<number, number>();
    const accidentalFor = (pitch: string, tied: boolean): GlyphName | undefined => {
      const { step, alter, octave } = parsePitch(pitch);
      const line = octave * 7 + step;
      sounded.set(line, alter);
      if (tied) return undefined;
      const stale = !altered.has(line) && previous.has(line) && previous.get(line) !== alter;
      const shown = stale || alter !== (altered.get(line) ?? alters[step]);
      altered.set(line, alter);
      return shown ? ACCIDENTALS[alter] : undefined;
    };

    let tick = 0;
    const items = (bar.notes ?? slashes(meter.time)).map((event, at, all): Item => {
      const length = parseDuration(event.duration)!;
      const base = { event: at, tick, length, up: false, graces: [], marks: [], optional: false, tie: "none" as const, tiedIn: false };
      tick += length.ticks;
      if (!isNote(event)) return { ...base, kind: bar.notes ? "rest" : "slash", y: MIDDLE };
      const tiedIn = isTiedTo(at ? all[at - 1] : before(index), event.pitch);
      const graces = (event.grace ?? []).map((pitch) => ({ y: lineOf(pitch), accidental: accidentalFor(pitch, false) }));
      const accidental = accidentalFor(event.pitch, tiedIn);
      const next = all[at + 1] ?? chart.bars[index + 1]?.notes?.[0];
      const y = lineOf(event.pitch);
      const tie = !event.tie ? "none" : next && isNote(next) && next.pitch === event.pitch ? "next" : "out";
      return { ...base, kind: "note", y, up: y > MIDDLE, accidental, graces, marks: event.marks ?? [], optional: event.optional ?? false, tie, tiedIn };
    });
    alterations[index] = new Map([...sounded].filter(([line, alter]) => alter !== alters[line % 7]));

    const triplets = tripletGroups(items.map((_, at) => (bar.notes ? bar.notes[at].duration : "q"))).map((group) => group.map((at) => items[at]));
    for (const group of beamsOf(items, triplets, meter.time)) {
      const up = pointsUp(group.map(({ y }) => y));
      for (const item of group) Object.assign(item, { beam: group, up });
    }
    const landing = lands(chart.bars, index);
    const [only, ...others] = spans[index];
    const held = index ? spans[index - 1] : [];
    const repeatsChord = !bar.pickup && !landing && others.length === 0 && held.length === 1 && only?.symbol === held[0].symbol && !only.optional;
    const isPushed = !landing && only?.continued === true && held.length > 1 && held.at(-1)!.ticks <= TICKS / 2;
    const marks = spans[index].map((span, chord) => ({ ...span, chord })).filter(({ continued }) => !continued || (others.length === 0 && !isPushed));
    return {
      index, meter, items, triplets, repeatsChord, beats: [],
      chords: marks.map(({ chord, at, symbol, optional }, place) => ({
        chord, tick: at, symbol,
        parens: { open: optional && !marks[place - 1]?.optional, close: optional && !marks[place + 1]?.optional },
      })),
    };
  });
}

const EMPTY = { items: [], triplets: [], beats: [], chords: [], repeatsChord: false };

export const drafted = ({ bars }: Chart, measures: Measure[]): Measure[] =>
  measures.map((measure, index) => {
    const { notes, chords = [] } = bars[index];
    const written = measure.chords.filter(({ tick }) => chords.some(({ beat }) => Math.round((beat - 1) * TICKS) === tick));
    return { ...measure, ...(!notes && { items: [], triplets: [] }), chords: written, repeatsChord: false };
  });

export const chordsOnly = (measure: Measure): Measure => ({ ...measure, items: [], triplets: [], beats: beatsToCount(measure) });

function beatsToCount({ chords, meter: { time, ticks }, repeatsChord }: Measure): number[] {
  const even = chords.every(({ tick }, at) => tick === (at * ticks) / chords.length);
  if (even || repeatsChord || ticks < barTicks(time)) return [];
  const beat = time.endsWith("/8") ? TICKS * 1.5 : TICKS;
  return Array.from({ length: ticks / beat }, (_, at) => at * beat).filter((tick) => !chords.some((chord) => chord.tick === tick));
}

const slashes = (time: string): Event[] => Array.from({ length: Math.round(barTicks(time) / TICKS) }, () => ({ rest: true, duration: "q" }));
