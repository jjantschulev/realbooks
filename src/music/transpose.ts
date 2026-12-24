import { ownBars } from "./blocks.ts";
import type { Bar, Chart, ChordEvent } from "./chart.ts";
import { isNote } from "./chart.ts";
import { transposeSymbol } from "./chord.ts";
import { formatPitch, intervalBetween, nameOf, parsePitch, simplify, transposePitch, type Interval } from "./pitch.ts";

const SPELLINGS: Record<string, string> = { "C#": "Db", "D#": "Eb", "G#": "Ab", "A#": "Bb", Cb: "B", Fb: "E", "E#": "F", "B#": "C", "F#": "Gb" };

export const plainKey = (key: string) => SPELLINGS[key] ?? key;

export function intervalTo(from: string, to: string): Interval {
  const up = intervalBetween(parsePitch(from), parsePitch(to));
  const octave = Math.round(up.semitones / 12 - 0.01);
  return { steps: up.steps - 7 * octave, semitones: up.semitones - 12 * octave };
}

export function transposeChart(chart: Chart, to: string): Chart {
  const interval = intervalTo(chart.key, to);
  if (!interval.steps && !interval.semitones) return chart;
  const moved = (pitch: string) => formatPitch(simplify(transposePitch(parsePitch(pitch), interval)));
  const movedKey = (key: string) => plainKey(nameOf(transposePitch(parsePitch(key), interval)));
  const movedChord = (chord: ChordEvent) => ({ ...chord, symbol: transposeSymbol(chord.symbol, interval) });
  const moveBar = (bar: Bar): Bar => ({
    ...bar,
    ...(bar.key && { key: movedKey(bar.key) }),
    ...(bar.chords && { chords: bar.chords.map(movedChord) }),
    ...(bar.alternates && { alternates: bar.alternates.map(movedChord) }),
    ...(bar.notes && {
      notes: bar.notes.map((event) => (isNote(event) ? { ...event, pitch: moved(event.pitch), ...(event.grace && { grace: event.grace.map(moved) }) } : event)),
    }),
  });
  const { arrangement } = chart;
  return { ...chart, key: to, bars: chart.bars.map(moveBar), ...(arrangement && { arrangement: arrangement.map((block) => (ownBars(block) ? { ...block, over: ownBars(block)!.map(moveBar) } : block)) }) };
}
