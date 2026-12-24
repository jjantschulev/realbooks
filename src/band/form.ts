import { analyse } from "../music/analyse.ts";
import { barTicks, meters, type Chart } from "../music/chart.ts";
import { parseChord, type Chord } from "../music/chord.ts";
import { spot } from "../music/changes.ts";
import { TICKS } from "../music/duration.ts";
import { parsePitch, pitchClass } from "../music/pitch.ts";
import { fitsOf, type Fit } from "../music/scale.ts";
import { playOrder, spansOf } from "../music/timeline.ts";

export type Harmony = { at: number; ticks: number; symbol: string; chord: Chord; fits: Fit[]; tonic: number };
export type Close = "four" | "phrase" | "section" | "form";
export type Cell = { at: number; index: number; beats: number; unit: number; harmony: Harmony[]; place: number; closes?: Close };
export type Chorus = { cells: Cell[]; bars: { bar: number; at: number; ticks: number }[]; ticks: number; bpm: (tempo: number) => number };

const GROUPS: Record<string, number[]> = { "2/2": [4], "4/4": [4], "3/4": [3], "2/4": [2], "5/4": [3, 2], "6/4": [3, 3], "6/8": [3, 3], "3/8": [3], "9/8": [3, 3, 3], "12/8": [3, 3, 3, 3] };
const DOTTED: Record<string, number[]> = { "6/8": [2], "9/8": [3], "12/8": [4] };
const PHRASE = 8;

type Placed = Omit<Cell, "index" | "place" | "closes"> & { opens: boolean; section: string };

export function chorusOf(chart: Chart, { compound, ...pass }: { last: boolean; compound?: boolean }): Chorus {
  const timing = meters(chart);
  const spans = spansOf(chart);
  const { chords } = analyse(chart);
  const order = playOrder(chart, pass);
  const bars: Chorus["bars"] = [];
  const placed: Placed[] = [];
  let at = 0;
  let section = "";
  order.forEach((bar, position) => {
    const { time, ticks } = timing[bar];
    const dotted = compound ? DOTTED[time] : undefined;
    const unit = dotted ? TICKS * 1.5 : time.endsWith("/8") ? TICKS / 2 : TICKS;
    const groups = dotted ?? GROUPS[time] ?? [Math.round(barTicks(time) / unit)];
    section = chart.bars[bar].section ?? section;
    groups.reduce((from, beats, group) => {
      const until = from + beats * unit;
      const onBeat = (tick: number) => Math.min(until, Math.max(from, Math.ceil((tick - 0.01) / unit) * unit));
      const harmony = spans[bar].flatMap((span, index): Harmony[] => {
        const [begin, end, chord] = [onBeat(span.at), onBeat(span.at + span.ticks), parseChord(span.symbol)];
        if (!chord || end <= begin) return [];
        const { tonality } = chords.get(spot(bar, index))!;
        return [{ at: at + begin, ticks: end - begin, symbol: span.symbol, chord, fits: fitsOf(chord, tonality), tonic: pitchClass(parsePitch(tonality.tonic)) }];
      });
      placed.push({ at: at + from, beats, unit, harmony, section, opens: group === 0 && opensPhrase(chart, order, position) });
      return until;
    }, 0);
    bars.push({ bar, at, ticks });
    at += ticks;
  });
  return { cells: inPhrases(placed), bars, ticks: at, bpm: (tempo) => (tempo * TICKS) / placed[0].unit };
}

function inPhrases(placed: Placed[]): Cell[] {
  let place = -1;
  const places = placed.map(({ opens }) => (place = opens || place === PHRASE - 1 ? 0 : place + 1));
  return placed.map(({ opens, section, ...cell }, index) => {
    const next = placed[index + 1];
    const closes = !next ? "form" : places[index + 1] === 0 ? (next.section === section ? "phrase" : "section") : places[index] === 3 ? "four" : undefined;
    return { ...cell, index, place: places[index], closes };
  });
}

function opensPhrase({ bars }: Chart, order: number[], position: number) {
  const { section, repeat, coda } = bars[order[position]];
  return position === 0 || section !== undefined || repeat === "start" || repeat === "both" || coda === true || order[position] < order[position - 1];
}

export const phrasesOf = <T extends Cell>(cells: T[]) =>
  cells.reduce<T[][]>((phrases, cell) => (cell.place === 0 || !phrases.length ? [...phrases, [cell]] : (phrases.at(-1)!.push(cell), phrases)), []);
