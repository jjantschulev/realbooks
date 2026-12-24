import { isNote, type Chart } from "./chart.ts";
import { parseChord, type Chord, type Family } from "./chord.ts";
import { ticksOf } from "./duration.ts";
import { parsePitch, pitchClass, type Pitch } from "./pitch.ts";
import { spansOf } from "./timeline.ts";

export const TONES = { chord: "Chord tone", tension: "Tension", outside: "Passing note" } as const;
export type Tone = keyof typeof TONES;

const TENSIONS: Record<Family, number[]> = {
  major: [2, 6, 9],
  minor: [2, 5, 9],
  dominant: [1, 2, 3, 6, 8, 9],
  "half-diminished": [2, 5, 8],
  diminished: [2, 5, 8, 11],
};

export function toneOf(pitch: Pitch, chord: Chord): Tone {
  const distance = (pitchClass(pitch) - pitchClass(chord.root) + 12) % 12;
  if (chord.core.includes(distance) || (chord.bass && pitchClass(chord.bass) === pitchClass(pitch))) return "chord";
  return [...chord.written, ...TENSIONS[chord.family], ...(chord.sus ? [4] : [])].includes(distance) ? "tension" : "outside";
}

export function tonesOf(chart: Chart): Map<string, Tone> {
  const tones = new Map<string, Tone>();
  spansOf(chart).forEach((spans, bar) => {
    let tick = 0;
    (chart.bars[bar].notes ?? []).forEach((event, index) => {
      const span = spans.findLast(({ at }) => at <= tick);
      const chord = span && parseChord(span.symbol);
      if (chord && isNote(event)) tones.set(`${bar}:${index}`, toneOf(parsePitch(event.pitch), chord));
      tick += ticksOf(event.duration);
    });
  });
  return tones;
}
