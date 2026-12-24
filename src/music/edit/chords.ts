import { meters, type Bar, type Chart, type ChordEvent } from "../chart.ts";
import { TICKS } from "../duration.ts";
import { signature } from "../key.ts";
import { accidentalOf, parsePitch, pitchClass } from "../pitch.ts";
import { spansOf } from "../timeline.ts";
import { grown, moved, withBar, type Place, type Written } from "./place.ts";
import { without } from "./tidy.ts";

export const tickOf = ({ beat }: ChordEvent) => Math.round((beat - 1) * TICKS);

const withChords = (chart: Chart, bar: number, chords: ChordEvent[]): Chart => {
  const rest = without(chart.bars[bar], "chords");
  return withBar(chart, bar, chords.length ? { ...rest, chords } : rest);
};

export const chordAt = (chart: Chart, { bar, tick }: Place) => chart.bars[bar]?.chords?.find((chord) => tickOf(chord) === tick);

export const chordPlaces = ({ bars }: Chart): Place[] => bars.flatMap(({ chords = [] }, bar) => chords.map((chord) => ({ bar, tick: tickOf(chord) })));

export function writeChord(chart: Chart, place: Place, symbol: string, ticks: number): Written {
  const ready = grown(chart, place.bar + 1);
  const kept = (ready.bars[place.bar].chords ?? []).filter((chord) => tickOf(chord) < place.tick || tickOf(chord) >= place.tick + ticks);
  const chords = [...kept, { beat: place.tick / TICKS + 1, symbol }].sort((a, b) => a.beat - b.beat);
  return { chart: withChords(ready, place.bar, chords), next: moved(ready, place, ticks) };
}

export const changeChord = (chart: Chart, place: Place, symbol: string): Chart =>
  withChords(chart, place.bar, (chart.bars[place.bar].chords ?? []).map((chord) => (tickOf(chord) === place.tick ? { ...chord, symbol } : chord)));

export const eraseChord = (chart: Chart, place: Place): Chart =>
  withChords(chart, place.bar, (chart.bars[place.bar].chords ?? []).filter((chord) => tickOf(chord) !== place.tick));

export function replaceSpan(chart: Chart, { bar, tick }: Place, by: ChordEvent[]): Chart {
  const chords = (chart.bars[bar].chords ?? []).filter((chord) => tickOf(chord) !== tick);
  return withChords(chart, bar, [...chords, ...by].sort((a, b) => a.beat - b.beat));
}

export function withHeldChords(chart: Chart, needs: (bar: Bar, index: number) => boolean, silent?: string): Chart {
  const spans = spansOf(chart);
  const bars = chart.bars.map((bar, index): Bar => {
    if (bar.pickup || !needs(bar, index) || bar.chords?.[0]?.beat === 1) return bar;
    const symbol = spans[index][0]?.continued ? spans[index][0].symbol : silent;
    return symbol ? { ...bar, chords: [{ beat: 1, symbol }, ...(bar.chords ?? [])] } : bar;
  });
  return { ...chart, bars };
}

const DEGREES: Record<number, string> = { 0: "maj7", 2: "m7", 4: "m7", 5: "maj7", 7: "7", 9: "m7", 11: "m7b5" };
const CHROMATIC = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const LETTERS = "CDEFGAB";

export function rootsIn(key: string): string[] {
  const scale = signature(key).map((alter, step) => LETTERS[step] + accidentalOf(alter));
  return CHROMATIC.map((name, at) => scale.find((each) => pitchClass(parsePitch(each)) === at) ?? name);
}

export const naturalChord = (key: string, root: string) => root + (DEGREES[(pitchClass(parsePitch(root)) - pitchClass(parsePitch(key)) + 12) % 12] ?? "7");

export const keyAt = (chart: Chart, bar: number) => meters(chart)[Math.min(bar, chart.bars.length - 1)].key;
export const timeAt = (chart: Chart, bar: number) => meters(chart)[Math.min(bar, chart.bars.length - 1)].time;
