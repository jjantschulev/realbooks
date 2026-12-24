import { NO_CHORD, parseChord } from "../../src/music/chord.ts";
import type { Bar } from "../../src/music/chart.ts";
import { pitchClass } from "../../src/music/pitch.ts";

const SPAN = 3;
export type Print = Map<string, number>;

export function printOf(bars: Bar[]): Print {
  const steps: { root: number; family: string }[] = [];
  for (const { chords = [] } of bars)
    for (const { symbol } of chords) {
      if (symbol === NO_CHORD) continue;
      const chord = parseChord(symbol)!;
      const [root, family] = [pitchClass(chord.root), chord.family[0]];
      const last = steps.at(-1);
      if (last?.root !== root || last.family !== family) steps.push({ root, family });
    }
  const print: Print = new Map();
  for (let at = 0; at + SPAN <= steps.length; at++) {
    const span = steps.slice(at, at + SPAN);
    const name = span.map(({ root, family }) => `${(root - span[0].root + 12) % 12}${family}`).join(" ");
    print.set(name, (print.get(name) ?? 0) + 1);
  }
  return print;
}

export function likeness(one: Print, other: Print): number {
  let shared = 0;
  let total = 0;
  for (const [name, count] of one) shared += Math.min(count, other.get(name) ?? 0);
  for (const print of [one, other]) for (const count of print.values()) total += count;
  return total ? (2 * shared) / total : 0;
}
