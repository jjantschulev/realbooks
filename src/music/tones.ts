import { isNote, type Chart } from "./chart.ts";
import { parseChord, type Chord, type Family } from "./chord.ts";
import { ticksOf } from "./duration.ts";
import { parsePitch, pitchClass, type Pitch } from "./pitch.ts";
import { spansOf } from "./timeline.ts";

export const TONES = { inside: "Chord tone", outside: "Not a chord tone" } as const;
export type Tone = keyof typeof TONES;

const TENSIONS: Record<Family, number[]> = {
  major: [2, 6, 9],
  minor: [2, 5, 9],
  dominant: [1, 2, 3, 6, 8, 9],
  "half-diminished": [2, 5, 8],
  diminished: [2, 5, 8, 11],
};

const above = (pitch: Pitch, { root }: Chord) => (pitchClass(pitch) - pitchClass(root) + 12) % 12;

export const isChordTone = (pitch: Pitch, chord: Chord) =>
  [...chord.core, ...chord.written].includes(above(pitch, chord)) || (chord.bass !== undefined && pitchClass(chord.bass) === pitchClass(pitch));

export const clashes = (pitch: Pitch, chord: Chord) => !isChordTone(pitch, chord) && ![...TENSIONS[chord.family], ...(chord.sus ? [4] : [])].includes(above(pitch, chord));

export function tonesOf(chart: Chart): Map<string, Tone> {
  const tones = new Map<string, Tone>();
  spansOf(chart).forEach((spans, bar) => {
    let tick = 0;
    (chart.bars[bar].notes ?? []).forEach((event, index) => {
      const span = spans.findLast(({ at }) => at <= tick);
      const chord = span && parseChord(span.symbol);
      if (chord && isNote(event)) tones.set(`${bar}:${index}`, isChordTone(parsePitch(event.pitch), chord) ? "inside" : "outside");
      tick += ticksOf(event.duration);
    });
  });
  return tones;
}
