import { barTicks, isNote, meters, type Chart, type Event, type Mark, type Meter } from "../music/chart.ts";
import { parseDuration, TICKS, tripletGroups, type Duration } from "../music/duration.ts";
import { signature } from "../music/key.ts";
import { parsePitch, staffPosition } from "../music/pitch.ts";
import { spansOf } from "../music/timeline.ts";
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
export type ChordMark = { chord: number; tick: number; symbol: string; optional: boolean };
export type Measure = { index: number; meter: Meter; items: Item[]; triplets: Item[][]; chords: ChordMark[]; repeatsChord: boolean };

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

function beamsOf(items: Item[], triplets: Item[][], time: string): Item[][] {
  const groups: Item[][] = [];
  const window = beamWindow(time, items);
  const groupOf = (item: Item) => triplets.find((triplet) => triplet.includes(item)) ?? Math.floor(item.tick / window);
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
  let previous = new Map<number, number>();
  const last = (index: number): Event | undefined => chart.bars[index]?.notes?.at(-1);
  const before = (index: number): Event | undefined => {
    const { ending } = chart.bars[index];
    if (!ending || ending === 1 || chart.bars[index - 1]?.ending === ending) return last(index - 1);
    return last(chart.bars.findLastIndex((bar, at) => at < index && !bar.ending));
  };
  const isTiedTo = (from: Event | undefined, pitch: string) => from !== undefined && isNote(from) && from.tie === true && from.pitch === pitch;

  return chart.bars.map((bar, index) => {
    const meter = timing[index];
    const alters = signature(meter.key);
    const altered = new Map<number, number>();
    const accidentalFor = (pitch: string, tied: boolean): GlyphName | undefined => {
      const { step, alter, octave } = parsePitch(pitch);
      const line = octave * 7 + step;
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
    previous = new Map([...altered].filter(([line, alter]) => alter !== alters[line % 7]));

    const triplets = tripletGroups(items.map((_, at) => (bar.notes ? bar.notes[at].duration : "q"))).map((group) => group.map((at) => items[at]));
    for (const group of beamsOf(items, triplets, meter.time)) {
      const up = pointsUp(group.map(({ y }) => y));
      for (const item of group) Object.assign(item, { beam: group, up });
    }
    const marks = spans[index].map((span, chord) => ({ ...span, chord })).filter(({ continued }) => !continued);
    const before_ = index ? spans[index - 1].at(-1)?.symbol : undefined;
    const isSame = spans[index].length === 1 && spans[index][0].symbol === before_ && !spans[index][0].optional;
    const carried = spans[index].length > 0 && marks.length < spans[index].length;
    const repeatsChord = !bar.pickup && (isSame || (carried && marks.length === 0));
    return {
      index, meter, items, triplets, repeatsChord,
      chords: repeatsChord ? [] : marks.map(({ chord, at, symbol, optional }) => ({ chord, tick: at, symbol, optional })),
    };
  });
}

const slashes = (time: string): Event[] => Array.from({ length: Math.round(barTicks(time) / TICKS) }, () => ({ rest: true, duration: "q" }));
