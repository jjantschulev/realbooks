import { nameOf, parsePitch, pitchClass, type Pitch } from "./pitch.ts";

export const MAJOR_KEYS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

const FIFTHS: Record<string, number> = { Cb: -7, Gb: -6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7 };
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];

export const isKey = (name: string) => name in FIFTHS;

export function signature(key: string): number[] {
  const fifths = FIFTHS[key];
  const alters = [0, 0, 0, 0, 0, 0, 0];
  const steps = fifths < 0 ? [...SHARP_ORDER].reverse() : SHARP_ORDER;
  for (const step of steps.slice(0, Math.abs(fifths))) alters[step] = Math.sign(fifths);
  return alters;
}

export const relativeMinor = (key: string) => {
  const { step, alter, octave } = parsePitch(key);
  const minor: Pitch = { step: (step + 5) % 7, alter: 0, octave };
  const target = (pitchClass({ step, alter, octave }) + 9) % 12;
  const gap = ((target - pitchClass(minor) + 18) % 12) - 6;
  return nameOf({ ...minor, alter: gap });
};
