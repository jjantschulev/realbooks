import type { Chord, Family } from "./chord.ts";
import { parsePitch, pitchClass } from "./pitch.ts";
import type { Tonality } from "./tonality.ts";

export type Fit = "chord" | "scale" | "outside";

const SCALES: Record<Family, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dominant: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 9, 10],
  "half-diminished": [0, 1, 3, 5, 6, 8, 10],
  diminished: [0, 2, 3, 5, 6, 8, 9, 11],
};
const KEYS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

const LYDIAN: Partial<Record<Family, number[]>> = { major: [0, 2, 4, 6, 7, 9, 11], dominant: [0, 2, 4, 6, 7, 9, 10] };

const from = (root: number, tones: number[]) => tones.map((tone) => (tone + root) % 12);

export function fitsOf(chord: Chord, { tonic, minor }: Tonality): Fit[] {
  const root = pitchClass(chord.root);
  const core = from(root, chord.core);
  const home = from(pitchClass(parsePitch(tonic)), KEYS[minor ? "minor" : "major"]);
  const isAtHome = chord.family === "dominant" ? home.includes(root) : core.every((tone) => home.includes(tone));
  const own = (isAtHome ? SCALES : { ...SCALES, ...LYDIAN })[chord.family].filter((tone) => !(chord.altered && (tone === 2 || tone === 9)));
  const written = from(root, chord.written);
  const colours = isAtHome ? home.filter((tone) => !core.includes((tone + 1) % 12) || from(root, own).includes(tone)) : from(root, own);
  return Array.from({ length: 12 }, (_, pc) => (core.includes(pc) ? "chord" : colours.includes(pc) || written.includes(pc) ? "scale" : "outside"));
}
