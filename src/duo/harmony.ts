import type { Harmony as Written } from "../band/form.ts";
import type { Chord } from "../music/chord.ts";
import { pitchClass } from "../music/pitch.ts";

export type Harmony = { root: number; kind: number };

const QUALITIES = ["major", "dominant", "minor", "half diminished", "diminished", "suspended"] as const;
const OCTAVE = 12;

export const SILENT: Harmony = { root: OCTAVE, kind: QUALITIES.length * OCTAVE };

function qualityOf({ core }: Chord): (typeof QUALITIES)[number] {
  const hasSeventh = core.includes(10);
  if (core.includes(4)) return hasSeventh ? "dominant" : "major";
  if (!core.includes(3)) return "suspended";
  if (core.includes(7) || !core.includes(6)) return "minor";
  return hasSeventh ? "half diminished" : "diminished";
}

export function heardAs({ chord }: Written): Harmony {
  const root = pitchClass(chord.bass ?? chord.root);
  const inversion = (root - pitchClass(chord.root) + OCTAVE) % OCTAVE;
  return { root, kind: QUALITIES.indexOf(qualityOf(chord)) * OCTAVE + inversion };
}
