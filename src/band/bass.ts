import type { Chord, Family } from "../music/chord.ts";
import { pitchClass } from "../music/pitch.ts";
import type { Cell } from "./form.ts";
import { pick, spice, type Random } from "./random.ts";

export type BassNote = { at: number; ticks: number; midi: number; gain: number };
type Step = { tone: string; at: number; length: number };
type Moment = { chord: Chord; fresh: boolean; motion: number | null; phraseEnd: boolean };
type Rule = { name: string; beats: number; steps: Step[]; weight: number; out?: number; when?: (moment: Moment) => boolean };
export type BassBook = Rule[];

const LOWEST = 28;
const HIGHEST = 52;
const MEMORY = 8;

const quarters = (tones: string): Step[] => tones.split(" ").map((tone, at) => ({ tone, at, length: 0.94 }));
const timed = (text: string): Step[] =>
  text.split(" ").map((token) => {
    const [tone, at, length] = token.split("@").flatMap((part) => part.split(":"));
    return { tone, at: Number(at) - 1, length: Number(length) };
  });

const fresh = ({ fresh }: Moment) => fresh;
const held = ({ fresh }: Moment) => !fresh;
const moves = (...semitones: number[]) => (moment: Moment) => moment.motion !== null && semitones.includes(moment.motion);
const isDominant = ({ chord }: Moment) => chord.family === "dominant";
const isBright = ({ chord }: Moment) => chord.family === "major" || chord.family === "dominant";
const isMinor = ({ chord }: Moment) => chord.family === "minor";

export const WALKING: BassBook = [
  { name: "arpeggio, then a half step from below", beats: 4, steps: quarters("1 3 5 n-1"), weight: 5, when: fresh },
  { name: "arpeggio, then a half step from above", beats: 4, steps: quarters("1 3 5 n+1"), weight: 5, when: fresh },
  { name: "scale up", beats: 4, steps: quarters("1 2 3 n-1"), weight: 5, when: fresh },
  { name: "scale up to the fourth", beats: 4, steps: quarters("1 2 3 3+1"), weight: 7, when: (moment) => fresh(moment) && moves(5)(moment) && isBright(moment) },
  { name: "chromatic walk up a fourth", beats: 4, steps: quarters("1 2 3 n-1"), weight: 7, when: (moment) => fresh(moment) && moves(5)(moment) && isMinor(moment) },
  { name: "scale down", beats: 4, steps: quarters("8 7 6 5"), weight: 5, when: (moment) => fresh(moment) && moves(5, 7)(moment) },
  { name: "scale down, then an approach", beats: 4, steps: quarters("8 7 5 n+1"), weight: 4, when: fresh },
  { name: "root, fifth, octave", beats: 4, steps: quarters("1 5 8 n-1"), weight: 3, when: fresh },
  { name: "fifth and third", beats: 4, steps: quarters("1 5 3 n+1"), weight: 3, when: fresh },
  { name: "octave drop", beats: 4, steps: quarters("8 1 5 n-1"), weight: 1.5, out: 0.2, when: fresh },
  { name: "sixth on top", beats: 4, steps: quarters("1 3 5 6"), weight: 3, when: (moment) => fresh(moment) && isBright(moment) },
  { name: "root, fifth, sixth, fifth", beats: 4, steps: quarters("1 5 6 5"), weight: 1.5, when: (moment) => fresh(moment) && isBright(moment) },
  { name: "double approach from below", beats: 4, steps: quarters("1 5 n-2 n-1"), weight: 3, out: 0.15, when: fresh },
  { name: "double approach from above", beats: 4, steps: quarters("1 3 n+2 n+1"), weight: 3, out: 0.15, when: fresh },
  { name: "enclosure", beats: 4, steps: quarters("1 5 n+1 n-1"), weight: 2, out: 0.3, when: fresh },
  { name: "enclosure the other way", beats: 4, steps: quarters("1 3 n-1 n+1"), weight: 1.5, out: 0.35, when: fresh },
  { name: "dominant of the next chord", beats: 4, steps: quarters("1 3 5 n+7"), weight: 2, when: fresh },
  { name: "tritone colour", beats: 4, steps: quarters("1 7 5-1 n+1"), weight: 1.5, out: 0.5, when: (moment) => fresh(moment) && isDominant(moment) },
  { name: "chromatic climb", beats: 4, steps: quarters("1 1+1 2 2+1"), weight: 2, out: 0.4, when: (moment) => fresh(moment) && moves(4, 5)(moment) },
  { name: "start on the third", beats: 4, steps: quarters("3 5 8 n-1"), weight: 1, out: 0.6, when: (moment) => fresh(moment) && !moment.phraseEnd },
  { name: "pedal", beats: 4, steps: quarters("1 1 1 n-1"), weight: 1, out: 0.45, when: fresh },
  { name: "repeated notes", beats: 4, steps: quarters("1 1 5 5"), weight: 1.2, out: 0.2, when: fresh },
  { name: "skip on two", beats: 4, steps: timed("1@1:.9 3@2:.55 3@2.5:.35 5@3:.9 n-1@4:.9"), weight: 1.5, out: 0.25, when: fresh },
  { name: "skip into the next bar", beats: 4, steps: timed("1@1:.9 5@2:.9 3@3:.9 n+1@4:.55 n+1@4.5:.35"), weight: 1.5, out: 0.25, when: fresh },
  { name: "second bar: from the fifth down", beats: 4, steps: quarters("5 3 2 n+1"), weight: 4, when: held },
  { name: "second bar: from the octave down", beats: 4, steps: quarters("8 7 5 3"), weight: 4, when: held },
  { name: "second bar: from the fifth up", beats: 4, steps: quarters("5 6 7 n-1"), weight: 3, when: held },
  { name: "second bar: from the third", beats: 4, steps: quarters("3 5 8 n-1"), weight: 3, when: held },
  { name: "second bar: root and approach", beats: 4, steps: quarters("1 5 n-2 n-1"), weight: 4, when: held },
  { name: "second bar: high and chromatic", beats: 4, steps: quarters("7 6 5 5-1"), weight: 1.5, out: 0.4, when: held },
  { name: "root and approach from below", beats: 2, steps: quarters("1 n-1"), weight: 4 },
  { name: "root and approach from above", beats: 2, steps: quarters("1 n+1"), weight: 5 },
  { name: "root and fifth", beats: 2, steps: quarters("1 5"), weight: 3 },
  { name: "root and third", beats: 2, steps: quarters("1 3"), weight: 4 },
  { name: "octave", beats: 2, steps: quarters("8 1"), weight: 0.8, out: 0.2 },
  { name: "waltz arpeggio", beats: 3, steps: quarters("1 3 5"), weight: 5 },
  { name: "waltz approach from below", beats: 3, steps: quarters("1 5 n-1"), weight: 4 },
  { name: "waltz approach from above", beats: 3, steps: quarters("1 3 n+1"), weight: 4 },
  { name: "waltz scale", beats: 3, steps: quarters("1 2 3"), weight: 3 },
  { name: "waltz double approach", beats: 3, steps: quarters("1 n-2 n-1"), weight: 2, out: 0.2 },
  { name: "waltz long root", beats: 3, steps: timed("1@1:1.9 5@3:.9"), weight: 3 },
  { name: "waltz fall", beats: 3, steps: quarters("8 7 5"), weight: 2, when: held },
  { name: "one beat", beats: 1, steps: quarters("1"), weight: 1 },
];

export const TWO_FEEL: BassBook = [
  { name: "root and fifth", beats: 4, steps: timed("1@1:1.9 5@3:1.9"), weight: 6 },
  { name: "root and lower fifth", beats: 4, steps: timed("1@1:1.9 5-12@3:1.9"), weight: 4 },
  { name: "root and third", beats: 4, steps: timed("1@1:1.9 3@3:1.9"), weight: 2 },
  { name: "root, fifth and approach", beats: 4, steps: timed("1@1:1.9 5@3:.9 n-1@4:.9"), weight: 4 },
  { name: "root, fifth and approach from above", beats: 4, steps: timed("1@1:1.9 5@3:.9 n+1@4:.9"), weight: 4 },
  { name: "octave", beats: 4, steps: timed("1@1:1.9 8@3:1.9"), weight: 2, out: 0.1 },
  { name: "pickup", beats: 4, steps: timed("1@1:1.9 5@3:1.4 n-1@4.5:.45"), weight: 3 },
  { name: "walk up", beats: 4, steps: quarters("1 2 3 n-1"), weight: 1.5, out: 0.2 },
  { name: "long root", beats: 2, steps: timed("1@1:1.9"), weight: 6 },
  { name: "root and approach", beats: 2, steps: timed("1@1:1.4 n-1@2.5:.45"), weight: 2 },
  { name: "waltz root", beats: 3, steps: timed("1@1:2.8"), weight: 4 },
  { name: "waltz root and fifth", beats: 3, steps: timed("1@1:1.9 5@3:.9"), weight: 4 },
  { name: "one beat", beats: 1, steps: quarters("1"), weight: 1 },
];

export const BOSSA: BassBook = [
  { name: "root and fifth", beats: 4, steps: timed("1@1:1.4 5@2.5:.5 5@3:1.4 1@4.5:.5"), weight: 6 },
  { name: "low fifth", beats: 4, steps: timed("1@1:1.4 5-12@2.5:.5 5-12@3:1.4 1@4.5:.5"), weight: 5 },
  { name: "fifth and octave", beats: 4, steps: timed("1@1:1.4 5@2.5:.5 8@3:1.4 5@4.5:.5"), weight: 2 },
  { name: "approach", beats: 4, steps: timed("1@1:1.4 5@2.5:.5 5@3:1.4 n-1@4.5:.5"), weight: 3 },
  { name: "third", beats: 4, steps: timed("1@1:1.4 3@2.5:.5 5@3:1.4 n+1@4.5:.5"), weight: 1.5, out: 0.25 },
  { name: "half bar", beats: 2, steps: timed("1@1:1.4 5@2.5:.5"), weight: 4 },
  { name: "half bar with approach", beats: 2, steps: timed("1@1:1.4 n+1@2.5:.5"), weight: 2 },
  { name: "three beats", beats: 3, steps: timed("1@1:1.4 5@2.5:.5 5@3:.9"), weight: 1 },
  { name: "one beat", beats: 1, steps: quarters("1"), weight: 1 },
];

export const TUMBAO: BassBook = [
  { name: "tumbao", beats: 4, steps: timed("1@1:1.3 5@2.5:1.3 n@4:.9"), weight: 5 },
  { name: "tumbao with octave", beats: 4, steps: timed("1@1:1.3 5@2.5:1.3 8@4:.9"), weight: 3 },
  { name: "calypso", beats: 4, steps: timed("1@1:1.4 3@2.5:.5 5@3:.9 5@4:.9"), weight: 3 },
  { name: "half bar", beats: 2, steps: timed("1@1:1.3 5@2.5:.5"), weight: 1 },
  { name: "three beats", beats: 3, steps: timed("1@1:1.4 5@2.5:.5 8@3:.9"), weight: 1 },
  { name: "one beat", beats: 1, steps: quarters("1"), weight: 1 },
];

export const GROOVE: BassBook = [
  { name: "root and octave", beats: 4, steps: timed("1@1:.9 1@2.5:.4 8@3:.4 7@3.5:.4 5@4.5:.4"), weight: 4 },
  { name: "syncopated root", beats: 4, steps: timed("1@1:.7 1@2:.3 5@2.5:.4 7@3.5:.9 8@4.5:.4"), weight: 4 },
  { name: "simple", beats: 4, steps: timed("1@1:1.4 1@2.5:.9 5@3.5:.9 n-1@4.5:.4"), weight: 4 },
  { name: "half bar", beats: 2, steps: timed("1@1:.9 5@2.5:.4"), weight: 1 },
  { name: "three beats", beats: 3, steps: timed("1@1:1.4 5@2.5:.4 7@3:.9"), weight: 1 },
  { name: "one beat", beats: 1, steps: quarters("1"), weight: 1 },
];

const SCALES: Record<Family, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dominant: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 9, 10],
  "half-diminished": [0, 1, 3, 5, 6, 8, 10],
  diminished: [0, 2, 3, 5, 6, 8, 9],
};

function toneAbove(chord: Chord, degree: number): number {
  if (degree === 8) return 12;
  if (degree === 5) return chord.core.find((tone) => tone >= 6 && tone <= 8) ?? 7;
  if (degree === 3 && chord.sus) return 5;
  return SCALES[chord.family][degree - 1];
}

function realise(steps: Step[], chord: Chord, root: number, next: number): number[] {
  return steps.map(({ tone }) => {
    const [, base, change = "0"] = tone.match(/^(n|\d)([+-]\d+)?$/)!;
    return (base === "n" ? next : root + toneAbove(chord, Number(base))) + Number(change);
  });
}

const octavesOf = (pc: number) => Array.from({ length: 6 }, (_, octave) => pc + 12 * octave).filter((midi) => midi >= LOWEST && midi <= HIGHEST);
const nearest = (pc: number, to: number) => octavesOf(pc).reduce((best, midi) => (Math.abs(midi - to) < Math.abs(best - to) ? midi : best));

function smoothness(line: number[], previous: number, next: number): number {
  if (line.some((midi) => midi < LOWEST || midi > HIGHEST + 3)) return 0;
  const leaps = [previous, ...line, next].slice(1).map((midi, at) => Math.abs(midi - [previous, ...line][at]));
  const middle = line.reduce((sum, midi) => sum + midi, 0) / line.length;
  return Math.exp(-leaps.reduce((sum, leap) => sum + Math.max(0, leap - 4) * 0.12, 0) - (leaps[0] === 0 ? 0.5 : 0) - Math.abs(middle - 38) * 0.05);
}

const bassPc = (chord: Chord) => pitchClass(chord.bass ?? chord.root);

export const lastNote = (chord: Chord, ticks: number): BassNote => ({ at: 0, ticks, midi: octavesOf(bassPc(chord))[0], gain: 0.9 });

export type BassOptions = { book: BassBook; adventure: number; swing: number; random: Random };

export function bassLine(cells: Cell[], following: Cell | undefined, { book, adventure, swing, random }: BassOptions): BassNote[] {
  const stretches = cells.flatMap((cell) => cell.harmony.map((harmony) => ({ ...harmony, cell })));
  const goal = following?.harmony[0]?.chord ?? null;
  const notes: BassNote[] = [];
  let previous = 38;
  let recent: { rule: Rule; line: string }[] = [];
  let bars = 0;
  const freshness = (rule: Rule, line: number[]) => (recent[0]?.rule === rule && rule.beats > 2 ? 0.3 : 1) * (recent.some((played) => played.line === line.join()) ? 0.25 : 1);
  stretches.forEach(({ chord, at, ticks, cell }, index) => {
    if (!chord) return;
    const next = stretches[index + 1]?.chord ?? goal ?? chord;
    bars = stretches[index - 1]?.chord === chord ? bars + 1 : 0;
    const { unit } = cell;
    const moment: Moment = { chord, fresh: bars % 2 === 0, motion: next === chord ? null : (pitchClass(next.root) - pitchClass(chord.root) + 12) % 12, phraseEnd: cell.phraseEnd };
    let left = Math.round(ticks / unit);
    let start = at;
    while (left > 0) {
      const beats = [4, 3, 2, 1].find((size) => size <= left)!;
      const rules = book.filter((rule) => rule.beats === beats && (chord.bass ? rule.steps[0].tone === "1" : rule.when?.(moment) ?? true));
      const options = (rules.length ? rules : book.filter((rule) => rule.beats === beats)).flatMap((rule) =>
        octavesOf(bassPc(chord)).map((root) => {
          const target = nearest(bassPc(next), root);
          const line = realise(rule.steps, chord.bass ? { ...chord, core: [0, 7] } : chord, root, target);
          return { rule, line, target, weight: spice(rule, adventure) * smoothness(line, previous, target) * freshness(rule, line) };
        }),
      );
      const { rule, line } = pick(options, ({ weight }) => weight, random);
      rule.steps.forEach(({ at: beat, length }, step) => {
        const whole = Math.floor(beat);
        const isOff = beat !== whole;
        notes.push({
          at: start + (whole + (isOff ? swing : 0)) * unit,
          ticks: length * unit,
          midi: line[step],
          gain: (isOff ? 0.72 : whole === 0 ? 0.95 : 0.86) + random() * 0.08,
        });
      });
      previous = line.at(-1)!;
      recent = [{ rule, line: line.join() }, ...recent].slice(0, MEMORY);
      start += beats * unit;
      left -= beats;
    }
  });
  return notes;
}
